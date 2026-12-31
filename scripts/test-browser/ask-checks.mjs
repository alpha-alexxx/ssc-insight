import assert from "node:assert/strict";
import path from "node:path";
import { writeFile } from "node:fs/promises";

/** Local synthetic inputs drive the real controlled AskView, not a props replica. */
export async function runAskBrowserChecks({
  page,
  screenshotRoot,
  artifactRoot,
  revision,
  sourceDiffHash,
  consoleProblems,
  caseFilter,
}) {
  const results = [];
  const text = () =>
    page.getByRole("textbox", { name: "Ask the agent, / for commands, @ for files" });
  const send = () => page.getByRole("button", { name: "Send", exact: true });
  const scope = () => page.getByRole("button", { name: /^Change task schedule,/ });
  const cdp = await page.context().newCDPSession(page);
  async function reset({ theme = "light", width = 1280, coarse = false } = {}) {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "pointer", value: coarse ? "coarse" : "fine" }],
    });
    await cdp.send("Emulation.setTouchEmulationEnabled", {
      enabled: coarse,
      maxTouchPoints: coarse ? 5 : 1,
    });
    await page.waitForFunction(
      (coarsePointer) => matchMedia("(pointer: coarse)").matches === coarsePointer,
      coarse,
    );
    await page.evaluate(() => window.qaState.resetQa());
    await text().waitFor();
    await page.waitForFunction(() => {
      const input = document.querySelector(
        'textarea[aria-label="Ask the agent, / for commands, @ for files"]',
      );
      return input instanceof HTMLTextAreaElement && !input.disabled;
    });
    await page.waitForFunction(
      () =>
        document.querySelector("[data-qa-harness]")?.getAttribute("data-qa-generation") ===
        String(window.qaState.generationTarget),
    );
    await page.waitForFunction(() => typeof window.qaState.setQaColorMode === "function");
    await page.evaluate((mode) => window.qaState.setQaColorMode(mode), theme);
    await page.waitForFunction((mode) => {
      const root = document.documentElement;
      return (
        root.dataset.colorMode === mode &&
        root.style.colorScheme === mode &&
        root.classList.contains("dark") === (mode === "dark")
      );
    }, theme);
    await page.waitForFunction(
      () => typeof window.qaState.syntheticStorage?.setSyntheticVision === "function",
    );
  }
  async function arm(label, expectReady = true) {
    await page.getByRole("button", { name: "Open tools", exact: true }).click();
    await page.getByRole("option", { name: new RegExp(`^${label}`) }).click();
    // A dirty confirmation resolves before the newly selected tool can appear.
    if (!expectReady) return;
    await (label === "Plan Todo"
      ? scope().waitFor()
      : page
          .locator(
            `[data-composer-command-chip="${label === "Analyse Mocks" ? "analyse-mocks" : "add-mock"}"]`,
          )
          .waitFor({ state: "visible" }));
  }
  async function shot(name) {
    await page.screenshot({ path: path.join(screenshotRoot, `${name}.png`), fullPage: true });
  }
  async function run(name, check) {
    if (caseFilter && !name.toLowerCase().includes(caseFilter)) return;
    try {
      const detail = await check();
      results.push({ name, pass: true, detail });
      console.log(`PASS ${name}`, JSON.stringify(detail));
    } catch (error) {
      const failureDiagnostics = await page
        .evaluate(() => ({
          draft: document.querySelector("textarea")?.value,
          activeElement: document.activeElement && {
            tag: document.activeElement.tagName,
            label: document.activeElement.getAttribute("aria-label"),
            text: document.activeElement.textContent,
          },
          trayText: document.querySelector('[role="dialog"][aria-label="Attachment sources"]')
            ?.textContent,
          files: Array.from(
            document.querySelectorAll(
              '[role="dialog"][aria-label="Attachment sources"] [data-file-id]',
            ),
          ).map((element) => ({
            id: element.getAttribute("data-file-id"),
            selected: element.getAttribute("data-selected"),
            controls: Array.from(element.querySelectorAll("button, input")).map((control) => ({
              label: control.getAttribute("aria-label"),
              title: control.getAttribute("title"),
              checked: control.getAttribute("aria-checked"),
              expanded: control.getAttribute("aria-expanded"),
            })),
          })),
          vision: window.qaState.syntheticStorage?.visionEnabled,
          visionCalls: window.qaState.syntheticStorage?.visionCalls,
          qaState: window.qaState,
        }))
        .catch(() => null);
      const storageProp = await page
        .locator("[data-qa-harness]")
        .getAttribute("data-qa-synthetic-storage");
      if (failureDiagnostics) Object.assign(failureDiagnostics, { storageProp });
      results.push({ name, pass: false, error: error.stack ?? error.message, failureDiagnostics });
      await page.screenshot({
        path: path.join(screenshotRoot, `failure-${results.length}.png`),
        fullPage: true,
      });
      console.error(`FAIL ${name}`, error);
    }
  }
  async function rects() {
    return page.evaluate(() => {
      const frame = document.querySelector("[data-ask-frame]");
      const main = document.querySelector("[data-ask-main]");
      const dock = document.querySelector("[data-composer-dock]");
      const targets = [...document.querySelectorAll("[data-composer-dock] button")].flatMap(
        (element) => {
          const rect = element.getBoundingClientRect();
          const after = getComputedStyle(element, "::after");
          if (
            !rect.width ||
            !rect.height ||
            after.content === "none" ||
            after.position === "static"
          )
            return [];
          const px = (value) => {
            if (value === "auto" || value === "none") return 0;
            const parsed = Number.parseFloat(value);
            return Number.isFinite(parsed) ? parsed : 0;
          };
          const style = getComputedStyle(element);
          const owner = element.closest("[data-composer-scope-capsule]") ?? element.parentElement;
          const parent = owner.getBoundingClientRect();
          const parentStyle = getComputedStyle(owner);
          // Pseudo hit rectangles use explicit insets; the corner chip's coarse
          // targets expand vertically and into the trailing gutter, not wider.
          const hit = {
            left: rect.left + px(after.left),
            right: rect.right - px(after.right),
            top: rect.top + px(after.top),
            bottom: rect.bottom - px(after.bottom),
          };
          return [
            {
              name: (element.getAttribute("aria-label") || "").startsWith("Change task schedule,")
                ? "Schedule tasks"
                : element.getAttribute("aria-label") || element.textContent?.trim() || "unnamed",
              accessibleName: element.getAttribute("aria-label"),
              // Compact corner-chip controls take a wider coarse inset to stay 44px.
              chip: Boolean(element.closest("[data-composer-command-chip]")),
              visual: {
                left: rect.left,
                right: rect.right,
                top: rect.top,
                bottom: rect.bottom,
                width: rect.width,
                height: rect.height,
              },
              hit: { ...hit, width: hit.right - hit.left, height: hit.bottom - hit.top },
              pseudo: {
                content: after.content,
                position: after.position,
                inset: after.inset,
                top: after.top,
                right: after.right,
                bottom: after.bottom,
                left: after.left,
                transform: after.transform,
                width: after.width,
                height: after.height,
                display: after.display,
                boxSizing: after.boxSizing,
                pointerEvents: after.pointerEvents,
              },
              style: { marginLeft: style.marginLeft, marginRight: style.marginRight },
              parent: {
                height: parent.height,
                width: parent.width,
                paddingLeft: parentStyle.paddingLeft,
                paddingTop: parentStyle.paddingTop,
                paddingBottom: parentStyle.paddingBottom,
              },
            },
          ];
        },
      );
      const data = Object.fromEntries(
        targets.map((target) => [
          target.name,
          {
            ...target.visual,
            marginLeft: 0,
            marginRight: 0,
            marginTop: 0,
            marginBottom: 0,
            parent: target.parent,
            hit: target.hit,
            pseudo: target.pseudo,
          },
        ]),
      );
      return {
        coarse: matchMedia("(pointer: coarse)").matches,
        reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
        dark: document.documentElement.classList.contains("dark"),
        width: document.documentElement.clientWidth,
        page: document.documentElement.scrollWidth,
        nested: Object.fromEntries(
          Object.entries({ frame, main, dock }).map(([name, element]) => [
            name,
            element
              ? {
                  clientWidth: element.clientWidth,
                  scrollWidth: element.scrollWidth,
                  overflowX: getComputedStyle(element).overflowX,
                }
              : null,
          ]),
        ),
        data,
        targets,
      };
    });
  }
  function assertCoarseHits(geometry) {
    const targets = geometry.targets;
    const overlaps = [];
    for (const target of targets) {
      // A 32px standalone Send has a 48px hit area; a 28px scoped Send has 44.
      // The compact 20px corner-chip controls take a 12px inset to reach 44px.
      const expectedHeight = target.visual.height + (target.chip ? 24 : 16);
      const expectedWidth = target.chip
        ? target.accessibleName?.startsWith("Remove ")
          ? target.visual.width + 24
          : target.visual.width
        : target.visual.width + 16;
      assert.equal(target.hit.width, expectedWidth, `${target.name}: ${JSON.stringify(target)}`);
      assert.ok(target.hit.width >= 44, `${target.name}: ${JSON.stringify(target)}`);
      assert.equal(target.hit.height, expectedHeight, `${target.name}: ${JSON.stringify(target)}`);
      assert.ok(target.hit.height >= 44, `${target.name}: ${JSON.stringify(target)}`);
      assert.notEqual(target.pseudo.pointerEvents, "none", `${target.name} pseudo target is inert`);
      for (const other of targets) {
        if (target === other) continue;
        if (
          target.hit.left < other.hit.right &&
          target.hit.right > other.hit.left &&
          target.hit.top < other.hit.bottom &&
          target.hit.bottom > other.hit.top
        ) {
          overlaps.push({
            target: target.name,
            other: other.name,
            targetHit: target.hit,
            otherHit: other.hit,
          });
        }
      }
    }
    assert.deepEqual(
      overlaps,
      [],
      "all 44px control hit rectangles, including chips, must be disjoint",
    );
    return { targets, overlaps };
  }

  // The actual bounded, enabled, rendered controls—not an assumed list. Portalled
  // menu content and file inputs do not get fabricated into visible disk targets.
  async function measureVisibleControls(rootSelector) {
    return page.locator(rootSelector).evaluate((root) => {
      const px = (value) => {
        if (value === "auto" || value === "none") return 0;
        const parsed = Number.parseFloat(value);
        return Number.isFinite(parsed) ? parsed : 0;
      };
      const rectData = (rect) => ({
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
        width: rect.right - rect.left,
        height: rect.bottom - rect.top,
      });
      const controls = [
        ...root.querySelectorAll(
          'button:not(:disabled), input:not(:disabled):not([type="file"]):not([type="hidden"]), textarea:not(:disabled), a[href], [role="checkbox"]:not([aria-disabled="true"]), [role="switch"]:not([aria-disabled="true"]), [role="menuitem"]:not([aria-disabled="true"]), [role="menuitemcheckbox"]:not([aria-disabled="true"]), [role="option"]:not([aria-disabled="true"])',
        ),
      ].filter((element) => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        if (
          !rect.width ||
          !rect.height ||
          style.display === "none" ||
          style.visibility !== "visible" ||
          style.pointerEvents === "none" ||
          Number(style.opacity) === 0
        )
          return false;
        if (element.closest('.sr-only, [inert], [aria-hidden="true"]')) return false;
        for (
          let parent = element.parentElement;
          parent && parent !== root;
          parent = parent.parentElement
        ) {
          const parentStyle = getComputedStyle(parent);
          if (
            parentStyle.display === "none" ||
            parentStyle.visibility !== "visible" ||
            parentStyle.pointerEvents === "none" ||
            Number(parentStyle.opacity) === 0 ||
            parent.classList.contains("sr-only")
          )
            return false;
        }
        const targetElement =
          element instanceof HTMLInputElement && element.type === "checkbox"
            ? (element.closest("label") ?? element)
            : element;
        const labelRect = targetElement.getBoundingClientRect();
        return targetElement === element || !labelRect.width || !labelRect.height
          ? element
          : targetElement;
      });
      const targets = [...new Set(controls)].map((element) => {
        const targetElement =
          element instanceof HTMLInputElement && element.type === "checkbox"
            ? element.closest("label")
            : element;
        const rect = targetElement.getBoundingClientRect();
        const after = getComputedStyle(element, "::after");
        let bounds = rect;
        let pseudo = null;
        if (
          after.position === "absolute" &&
          after.content !== "none" &&
          after.pointerEvents !== "none"
        ) {
          bounds = {
            left: rect.left + px(after.left),
            top: rect.top + px(after.top),
            right: rect.right - px(after.right),
            bottom: rect.bottom - px(after.bottom),
          };
          pseudo = {
            inset: after.inset,
            pointerEvents: after.pointerEvents,
            content: after.content,
          };
        }
        if (
          ![bounds.left, bounds.top, bounds.right, bounds.bottom].every((value) =>
            Number.isFinite(value),
          )
        ) {
          return {
            invalidTarget: element.outerHTML,
            invalidAfter: {
              top: after.top,
              right: after.right,
              bottom: after.bottom,
              left: after.left,
            },
          };
        }
        const hit = rectData(bounds);
        const center = document.elementFromPoint(
          hit.left + hit.width / 2,
          hit.top + hit.height / 2,
        );
        return {
          name:
            element.getAttribute("aria-label") ||
            element.textContent?.trim() ||
            element.getAttribute("title"),
          tag: element.tagName,
          type: element.getAttribute("type"),
          hit,
          pseudo,
          ownerAtCenter:
            center?.closest("button, label, [role='checkbox']")?.getAttribute("aria-label") ||
            center?.tag,
          centerHit:
            center === element ||
            element.contains(center) ||
            center?.closest("button, label, [role='checkbox']")?.contains(element) ||
            false,
          fontSize: Number.parseFloat(getComputedStyle(element).fontSize),
        };
      });
      const problems = [];
      for (const [index, target] of targets.entries()) {
        if (
          ![target.hit.left, target.hit.top, target.hit.right, target.hit.bottom].every((value) =>
            Number.isFinite(value),
          )
        ) {
          problems.push({ reason: "invalid-hit-box", target });
          continue;
        }
        if (target.hit.width < 44 || target.hit.height < 44)
          problems.push({ reason: "below-44", target });
        const element = controls[index];
        const scrollPositions = [];
        for (let parent = element.parentElement; parent; parent = parent.parentElement) {
          const style = getComputedStyle(parent);
          if (/auto|scroll/.test(style.overflow + style.overflowY + style.overflowX)) {
            scrollPositions.push({ parent, left: parent.scrollLeft, top: parent.scrollTop });
          }
        }
        const viewport = { left: window.scrollX, top: window.scrollY };
        let actual;
        try {
          // Rendered tray rows can begin below the fold. Verify their real center
          // after ordinary scrolling, then restore the captured viewport for screenshots.
          element.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
          const targetElement =
            element instanceof HTMLInputElement && element.type === "checkbox"
              ? (element.closest("label") ?? element)
              : element;
          const hit = rectData(targetElement.getBoundingClientRect());
          actual = document.elementFromPoint(hit.left + hit.width / 2, hit.top + hit.height / 2);
        } finally {
          for (const { parent, left, top } of scrollPositions.reverse()) {
            parent.scrollLeft = left;
            parent.scrollTop = top;
          }
          window.scrollTo(viewport.left, viewport.top);
        }
        const ownerAtCenter = actual?.closest("button, label, [role='checkbox']");
        if (!(actual === element || element.contains(actual) || ownerAtCenter?.contains(element))) {
          problems.push({ reason: "center-intercepted", target, actual: actual?.outerHTML });
        } else {
          target.centerHit = true;
          target.ownerAtCenter = ownerAtCenter?.getAttribute("aria-label") || actual?.tagName;
        }
        for (const other of targets.slice(index + 1)) {
          if (
            target.hit.left < other.hit.right &&
            target.hit.right > other.hit.left &&
            target.hit.top < other.hit.bottom &&
            target.hit.bottom > other.hit.top
          ) {
            problems.push({ reason: "overlap", one: target.name, two: other.name });
          }
        }
      }
      return { targets, problems };
    });
  }

  async function assertVisibleCoarseControls(rootSelector) {
    const result = await measureVisibleControls(rootSelector);
    assert(result.targets.length, `No visible enabled controls in ${rootSelector}`);
    assert.equal(result.problems.length, 0, JSON.stringify(result.problems));
    return result;
  }

  await reset();
  await run(
    "S1 Chat: Send-only submit, preserved busy draft, independent Stop, reduced motion",
    async () => {
      await text().fill("Synthetic ordinary Chat");
      await send().click();
      assert.equal(await text().inputValue(), "");
      assert.equal(await page.evaluate(() => window.qaState.chatSends.length), 1);
      assert.deepEqual(await page.evaluate(() => window.qaState.chatSends[0]), {
        value: "Synthetic ordinary Chat",
        screen: {
          view: "ask",
          date: new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()),
        },
        imageCount: 0,
      });
      await text().fill("Preserved after busy");
      await page.evaluate(() => {
        window.qaState.draftEvents = [];
        const textarea = document.querySelector("textarea");
        const record = (kind) =>
          window.qaState.draftEvents.push({
            kind,
            value: textarea.value,
            sends: window.qaState.chatSends.map((send) => send.value),
          });
        textarea.addEventListener("input", () => record("input"));
        textarea.addEventListener("blur", () => record("blur"));
        document.querySelector("form").addEventListener("submit", () => record("submit"), true);
        record("filled");
      });
      await page.evaluate(() => window.qaState.setChat({ streaming: true, phase: "streaming" }));
      await page.evaluate(() =>
        window.qaState.draftEvents.push({
          kind: "streaming",
          value: document.querySelector("textarea").value,
        }),
      );
      await page.getByRole("button", { name: "Stop", exact: true }).click();
      assert.equal(await page.evaluate(() => window.qaState.chatStops), 1);
      assert.equal(await page.evaluate(() => window.qaState.toolAborts), 0);
      await send().waitFor();
      assert.equal(
        await text().inputValue(),
        "Preserved after busy",
        JSON.stringify(await page.evaluate(() => window.qaState.draftEvents)),
      );
      await page.evaluate(() =>
        window.qaState.setChat({ error: "Synthetic provider failure", streaming: false }),
      );
      await page.getByText("That answer didn't come through", { exact: true }).waitFor();
      await page.getByRole("button", { name: "Retry", exact: true }).waitFor();
      assert.equal(await text().inputValue(), "Preserved after busy");
      const geometry = await rects();
      assert.equal(geometry.data.Send.width, 32);
      assert.equal(geometry.reduced, true);
      await shot("s1-chat-desktop-light");
      const state = await page.evaluate(() => ({
        draftEvents: window.qaState.draftEvents,
        chatSends: window.qaState.chatSends,
        chatStops: window.qaState.chatStops,
      }));
      return {
        ...geometry,
        ...state,
        errorNotice: "That answer didn't come through",
      };
    },
  );

  await run(
    "Analyse Mocks picks a window, sends optional focus and hands suggestions to Plan Todo",
    async () => {
      await reset();
      await arm("Analyse Mocks");
      const pickerTrigger = page.getByRole("button", {
        name: "Change data to analyse, Last 20",
        exact: true,
      });
      await pickerTrigger.waitFor();
      await text().fill("Focus on Quant accuracy");
      await send().click();
      await page.locator("[data-qa-analysis-run]").waitFor();
      assert.equal(
        await page.locator("[data-qa-analysis-run]").textContent(),
        "Focus on Quant accuracy|last-20",
      );
      const sendsBefore = await page.evaluate(() => window.qaState.chatSends.length);
      assert.equal(sendsBefore, 0, "Analyse never submits a Chat turn");

      await page.getByRole("button", { name: "Begin synthetic analysis", exact: true }).click();
      await page.getByRole("button", { name: "Stop", exact: true }).waitFor();
      assert.equal(
        await page.getByRole("button", { name: "Remove Analyse Mocks tool", exact: true }).count(),
        0,
        "the active tool chip cannot be removed while its run is in flight",
      );
      await page.getByRole("button", { name: "Stop", exact: true }).click();
      await page.waitForFunction(() => window.qaState.analysisAborts === 1);
      await page.getByRole("button", { name: "Remove Analyse Mocks tool", exact: true }).waitFor();

      await page
        .getByRole("button", { name: "Open Analyse Mocks tool options", exact: true })
        .click();
      const dialog = page.getByRole("dialog", { name: "Data to analyse", exact: true });
      await dialog.waitFor();
      assert.equal(await dialog.getByRole("radio").count(), 4);
      await dialog.getByRole("radio", { name: /Last 50/ }).click();
      await dialog.waitFor({ state: "detached" });
      await page.getByRole("button", { name: "Change data to analyse, Last 50" }).waitFor();

      await text().fill("");
      await send().click();
      await page.waitForFunction(() => window.qaState.analysisRun?.window === "last-50");
      assert.equal(await page.locator("[data-qa-analysis-run]").textContent(), "|last-50");
      assert.equal(await page.evaluate(() => window.qaState.chatSends.length), 0);

      await shot("analyse-mode-desktop-light");
      await page.getByRole("button", { name: "Emit synthetic suggestions", exact: true }).click();
      await page
        .getByRole("textbox", { name: "Ask the agent, / for commands, @ for files" })
        .waitFor();
      await page.waitForFunction(() => window.qaState.analysisReviews === 1);
      assert.deepEqual(await page.evaluate(() => window.qaState.todoSuggestions), [
        "GA revision block",
        "Timed Quant drill",
      ]);
      await scope().waitFor();

      const savedHistory = await page.evaluate(() =>
        JSON.parse(window.localStorage.getItem("ssc.ai.toolHistory.v1") ?? "[]"),
      );
      const savedAnalysis = savedHistory.find(
        (record) => record.kind === "analyse" && record.window === "last-50",
      );
      assert.ok(savedAnalysis, "the completed analysis is saved in device history");
      assert.equal(savedAnalysis.result?.empty, true);
      assert.equal(savedAnalysis.reasoning, "Synthetic reasoning.");
      assert.deepEqual(savedAnalysis.stages, ["read", "measure"]);

      // Phone width with a coarse pointer: the picker stays inside the viewport
      // and the compact trigger exposes a real coarse hit area.
      await reset({ width: 390, theme: "light", coarse: true });
      await arm("Analyse Mocks");
      const geometry = await page.evaluate(() => {
        const trigger = document.querySelector(
          'button[aria-label="Change data to analyse, Last 20"]',
        );
        const rect = trigger.getBoundingClientRect();
        const after = getComputedStyle(trigger, "::after");
        const px = (value) => Math.abs(parseFloat(value) || 0);
        return {
          documentWidth: document.documentElement.scrollWidth,
          viewport: window.innerWidth,
          visualHeight: rect.height,
          hitHeight: rect.height + px(after.top) + px(after.bottom),
          hitWidth: rect.width + px(after.left) + px(after.right),
        };
      });
      assert.equal(geometry.documentWidth, 390);
      assert.equal(geometry.visualHeight, 28);
      assert.ok(geometry.hitHeight >= 44 && geometry.hitWidth >= 44);
      await page
        .getByRole("button", { name: "Change data to analyse, Last 20", exact: true })
        .click();
      const phoneDialog = page.getByRole("dialog", { name: "Data to analyse", exact: true });
      await phoneDialog.waitFor();
      const dialogRect = await phoneDialog.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right, viewport: window.innerWidth };
      });
      assert.ok(dialogRect.left >= 0 && dialogRect.right <= dialogRect.viewport);
      await shot("analyse-picker-phone-light");
      await page.keyboard.press("Escape");
      await phoneDialog.waitFor({ state: "detached" });

      return {
        run: "focus prompt with Last 20, optional empty prompt with Last 50",
        stop: "host Stop aborts the synthetic run",
        review: "two suggestions reach the Todo review seam",
        geometry,
      };
    },
  );

  await run(
    "Personal-key usage panel shows No daily cap and a labelled 128k context window",
    async () => {
      async function setSyntheticAiStatus(status) {
        await page.waitForFunction(() => typeof window.qaState.setSyntheticAiStatus === "function");
        await page.evaluate((value) => window.qaState.setSyntheticAiStatus?.(value), status);
      }
      const visibleTrigger = () =>
        page.locator('button[aria-label^="Open context window and plan limits"]:visible');
      const personalUsage = {
        day: "2026-12-31",
        requests: 5,
        tokens: 1234,
        limits: { requests: null, tokens: null },
        resetAt: "2027-01-01T18:30:00.000Z",
        retryAfterSeconds: 3600,
      };
      const personalWindow = { limit: 128_000, estimated: true, source: "default" };
      const sharedUsage = {
        day: "2026-12-31",
        requests: 3,
        tokens: 1200,
        limits: { requests: 50, tokens: 800_000 },
        resetAt: "2027-01-01T18:30:00.000Z",
        retryAfterSeconds: 3600,
      };

      await reset();
      await setSyntheticAiStatus({
        source: "user",
        usage: personalUsage,
        contextWindow: personalWindow,
      });
      await page.locator('button[title*="Default 128k estimate"]:visible').waitFor();
      await visibleTrigger().click();
      const dialog = page.getByRole("dialog", {
        name: "Context window and plan limits",
        exact: true,
      });
      await dialog.waitFor();
      assert.equal(await dialog.getByText("Default 128k estimate", { exact: true }).count(), 1);
      assert.equal(await dialog.getByText("No daily cap", { exact: true }).count(), 2);
      assert.equal(await dialog.getByText("5 requests", { exact: true }).count(), 1);
      assert.equal(await dialog.getByText("1,234 tokens", { exact: true }).count(), 1);
      assert.equal(await dialog.getByText(/Limit reached/).count(), 0);
      assert.equal(await dialog.locator(".h-1").count(), 0);
      assert.equal(await dialog.locator('[role="meter"]').count(), 0);
      await shot("usage-personal-desktop-light");

      await setSyntheticAiStatus({
        source: "env",
        usage: sharedUsage,
        contextWindow: { limit: 200_000, estimated: false, source: "env" },
      });
      await dialog.getByText("Configured window (200k)", { exact: true }).waitFor();
      assert.equal(await dialog.getByText("No daily cap", { exact: true }).count(), 0);
      assert.equal(await dialog.locator(".h-1").count(), 2);
      await shot("usage-env-desktop-light");

      await setSyntheticAiStatus({
        source: "user",
        usage: personalUsage,
        contextWindow: personalWindow,
      });
      await dialog.getByText("Default 128k estimate", { exact: true }).waitFor();
      await page.evaluate(() => window.qaState.setQaColorMode("dark"));
      await page.waitForFunction(() => document.documentElement.classList.contains("dark"));
      await shot("usage-personal-desktop-dark");
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "detached" });

      await reset({ width: 390, theme: "light", coarse: true });
      await setSyntheticAiStatus({
        source: "user",
        usage: personalUsage,
        contextWindow: personalWindow,
      });
      await page.locator('button[title*="Default 128k estimate"]:visible').waitFor();
      await visibleTrigger().click();
      await page.getByText("Default 128k estimate", { exact: true }).waitFor();
      assert.equal(await page.getByText("No daily cap", { exact: true }).count(), 2);
      assert.equal(await page.getByText("5 requests", { exact: true }).count(), 1);
      assert.equal(await page.getByText(/Limit reached/).count(), 0);
      await shot("usage-personal-phone-light");
      await page.evaluate(() => window.qaState.setQaColorMode("dark"));
      await page.waitForFunction(() => document.documentElement.classList.contains("dark"));
      await shot("usage-personal-phone-dark");
      await page.keyboard.press("Escape");

      return {
        personal: "5 requests, 1,234 tokens, No daily cap ×2, Default 128k estimate",
        configured: "Configured window (200k) with two capped bars",
        screenshots: [
          "usage-personal-desktop-light",
          "usage-env-desktop-light",
          "usage-personal-desktop-dark",
          "usage-personal-phone-light",
          "usage-personal-phone-dark",
        ],
      };
    },
  );

  await run(
    "Read-only tool cards and citations render and hand a to-do proposal to review",
    async () => {
      await reset();
      await page.evaluate(() => {
        window.qaState.setChat({
          messages: [
            {
              id: "synthetic-user-1",
              role: "user",
              content: "What is my forecast?",
              at: "2026-12-30T10:00:00.000Z",
            },
            {
              id: "synthetic-assistant-1",
              role: "assistant",
              content: "Your forecast is measured from your saved mocks [Quant Notes].",
              at: "2026-12-30T10:00:01.000Z",
              toolCalls: [
                {
                  id: "call-forecast",
                  name: "calculateForecast",
                  status: "done",
                  input: { window: "last-20" },
                  output: { forecast: { available: false, reason: "needs-two-full-mocks" } },
                },
                {
                  id: "call-todos",
                  name: "proposeTodoReview",
                  status: "done",
                  output: {
                    kind: "todo-review-proposal",
                    needsUserReview: true,
                    created: false,
                    suggestions: [
                      { title: "Quant accuracy drill", notes: "20 questions", priority: "high" },
                    ],
                  },
                },
              ],
              sources: [{ name: "Quant Notes" }],
            },
          ],
        });
      });
      const forecastCard = page.locator('[data-tool-call="calculateForecast"]');
      await forecastCard.waitFor();
      assert.match(await forecastCard.innerText(), /Next-mock forecast/);
      assert.match(await forecastCard.innerText(), /Done/);
      const todoCard = page.locator('[data-tool-call="proposeTodoReview"]');
      await todoCard.waitFor();
      assert.match(await todoCard.innerText(), /Quant accuracy drill/);
      const sourceSummary = page.locator("summary").filter({ hasText: "Sources (1)" });
      await sourceSummary.waitFor();
      await sourceSummary.click();
      await page.getByText("Quant Notes", { exact: true }).last().waitFor();
      assert.equal(await page.evaluate(() => window.qaState.toolStarts), 0);
      assert.equal(await page.evaluate(() => window.qaState.analysisStarts), 0);
      await page.getByRole("button", { name: "Review in Plan Todo", exact: true }).click();
      await page.waitForFunction(() => window.qaState.todoSuggestions?.length === 1);
      assert.deepEqual(await page.evaluate(() => window.qaState.todoSuggestions), [
        "Quant accuracy drill",
      ]);
      await scope().waitFor();
      await shot("synthetic-tool-cards-citations");
      return {
        cards: ["Next-mock forecast", "Suggested to-dos"],
        sources: ["Quant Notes"],
        reviewSeeded: await page.evaluate(() => window.qaState.todoSuggestions),
      };
    },
  );

  await run("Real CDP IME and Enter do not submit; Mock has no Todo capsule", async () => {
    await reset();
    await text().fill("Keep prefix: ");
    await page.evaluate(() => {
      window.qaState.imeEvents = [];
      const textarea = document.querySelector("textarea");
      const record = (event) => {
        const sample = {
          type: event.type,
          key: event.key ?? "",
          code: event.code ?? "",
          isComposing: event.isComposing ?? false,
          draft: textarea.value,
          sends: window.qaState.chatSends.length,
        };
        if (event.type === "keydown")
          window.qaState.lastCompositionKey = { key: sample.key, isComposing: sample.isComposing };
        window.qaState.imeEvents.push(sample);
      };
      for (const type of [
        "compositionstart",
        "compositionupdate",
        "compositionend",
        "input",
        "keydown",
        "focus",
        "blur",
      ])
        textarea.addEventListener(type, record);
      textarea.addEventListener("focus", () =>
        textarea.setSelectionRange(textarea.value.length, textarea.value.length),
      );
      record({ type: "before-composition" });
    });
    await text().focus();
    const imeText = "समय सारणी";
    await cdp.send("Input.imeSetComposition", {
      text: imeText,
      selectionStart: imeText.length,
      selectionEnd: imeText.length,
    });
    await cdp.send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Enter",
      code: "Enter",
      windowsVirtualKeyCode: 13,
    });
    await cdp.send("Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "Enter",
      code: "Enter",
      windowsVirtualKeyCode: 13,
    });
    const ime = await page.evaluate(() => window.qaState.lastCompositionKey);
    assert.equal(ime.isComposing, true);
    assert.equal(await page.evaluate(() => window.qaState.chatSends.length), 0);
    assert.ok((await text().inputValue()).startsWith("Keep prefix: "));
    await page.evaluate(() =>
      window.qaState.imeEvents.push({
        type: "before-commit",
        value: document.querySelector("textarea").value,
      }),
    );
    // Chrome 154 has no supported imeCommitText command. A real Tab is the commit/blur boundary.
    await text().press("Tab");
    await page.evaluate(() =>
      window.qaState.imeEvents.push({ type: "after-tab", active: document.activeElement.tagName }),
    );
    const imeEvents = await page.evaluate(() => window.qaState.imeEvents);
    const committedDraft = await text().inputValue();
    assert.equal(committedDraft, `Keep prefix: ${imeText}`);
    assert.ok(imeEvents.some((event) => event.type === "compositionend"));
    assert.equal(await page.evaluate(() => document.activeElement.tagName === "TEXTAREA"), false);
    assert.equal(await page.evaluate(() => window.qaState.chatSends.length), 0);
    // Ordinary editing begins only after Tab has ended the native composition.
    await text().focus();
    await text().press("Control+A");
    await text().press("Backspace");
    assert.equal(await text().inputValue(), "");
    await text().pressSequentially("First line");
    await page.keyboard.press("Shift+Enter");
    await text().pressSequentially("second line");
    assert.equal(await text().inputValue(), "First line\nsecond line");
    assert.equal(await page.evaluate(() => window.qaState.chatSends.length), 0);
    await page.keyboard.press("Enter");
    assert.equal(
      await page.evaluate(() => window.qaState.chatSends.length),
      1,
      "ordinary Enter must preserve one existing composer submission",
    );
    assert.equal(await page.evaluate(() => window.qaState.lastCompositionKey.isComposing), false);
    await reset();
    await arm("Add Mock");
    await text().fill("Extract this synthetic scorecard");
    assert.equal(await scope().count(), 0);
    const submissionsBeforeRemoval = await page.evaluate(() => window.qaState.chatSends.length);
    await page.getByRole("button", { name: "Remove Add Mock tool", exact: true }).click();
    await page.locator('[data-composer-command-chip="add-mock"]').waitFor({ state: "detached" });
    assert.equal(await text().inputValue(), "Extract this synthetic scorecard");
    assert.equal(
      await page.evaluate(() => window.qaState.chatSends.length),
      submissionsBeforeRemoval,
    );
    await arm("Add Mock");
    assert.equal(await text().inputValue(), "Extract this synthetic scorecard");
    assert.equal(await scope().count(), 0);
    await send().click();
    await page.locator("[data-qa-mock-run]").waitFor();
    assert.equal(
      await page.evaluate(() => window.qaState.chatSends.length),
      submissionsBeforeRemoval,
    );
    assert.deepEqual(await page.evaluate(() => window.qaState.todoRun), null);
    assert.equal(
      await page.locator("[data-qa-mock-run]").textContent(),
      "Extract this synthetic scorecard",
    );
    return {
      ime,
      imeEvents,
      committedDraft,
      ordinaryEnter: { submissions: 1, imeSubmissions: 0, preservedNewline: true },
      removeMock: "existing Remove Add Mock chip preserves typed text",
      mock: "real MockToolRun seam",
    };
  });

  await run(
    "Todo arm/remove/cancel-switch preserve draft; dirty discard and embedded Stop",
    async () => {
      await reset();
      await text().fill("Create a synthetic conversation for the tool panel");
      await send().click();
      await page
        .getByText("Create a synthetic conversation for the tool panel", { exact: true })
        .waitFor();
      await arm("Plan Todo");
      const preserved = "A prompt survives scope operations";
      await text().fill(preserved);
      await scope().click();
      await page
        .getByRole("dialog", { name: "Schedule task", exact: true })
        .getByRole("button", { name: "Cancel", exact: true })
        .click();
      assert.equal(await text().inputValue(), preserved);
      await page.getByRole("button", { name: "Remove Plan Todo tool", exact: true }).click();
      assert.equal(await text().inputValue(), preserved);
      await arm("Add Mock");
      assert.equal(await text().inputValue(), preserved);
      await page.getByRole("button", { name: "Remove Add Mock tool", exact: true }).click();
      await page.locator('[data-composer-command-chip="add-mock"]').waitFor({ state: "detached" });
      assert.equal(await text().inputValue(), preserved);
      await arm("Plan Todo");
      await page.getByRole("button", { name: "Mark synthetic review dirty", exact: true }).click();
      await page.waitForFunction(() => window.qaState.toolDirty);
      await arm("Add Mock", false);
      const guard = page.getByRole("group", {
        name: "Approval needed: Discard this unapplied draft?",
        exact: true,
      });
      await guard.waitFor();
      await guard.getByRole("button", { name: "Keep editing", exact: true }).click();
      assert.equal(await text().inputValue(), preserved);
      await page.getByRole("button", { name: "Remove Plan Todo tool", exact: true }).click();
      await page.getByRole("button", { name: "Discard", exact: true }).waitFor();
      await page.getByRole("button", { name: "Discard", exact: true }).click();
      await arm("Plan Todo");
      await text().fill("Discard through the actual guard");
      await send().click();
      assert.equal(
        await page.evaluate(() => window.qaState.todoRun.prompt),
        "Discard through the actual guard",
      );
      await page.getByRole("button", { name: "Begin synthetic tool work", exact: true }).click();
      assert.equal(await scope().isDisabled(), true);
      assert.equal(await send().count(), 0);
      await page.getByRole("button", { name: "Stop", exact: true }).click();
      assert.equal(await page.evaluate(() => window.qaState.toolAborts), 1);
      assert.equal(await page.evaluate(() => window.qaState.chatStops), 0);
      await page.getByRole("button", { name: "Remove Plan Todo tool", exact: true }).click();
      await page.locator('[data-composer-command-chip="plan-todo"]').waitFor({ state: "detached" });
      await arm("Plan Todo");
      await page.getByRole("button", { name: "Mark synthetic review dirty", exact: true }).click();
      await page.waitForFunction(() => window.qaState.toolDirty);
      await arm("Add Mock", false);
      await page.getByRole("button", { name: "Discard", exact: true }).waitFor();
      await page.getByRole("button", { name: "Discard", exact: true }).click();
      assert.equal(await text().inputValue(), "");
      return {
        preservation: "arm, remove, switch",
        guard: "cancel and discard",
        stop: "tool abort only",
        textAfterControlledSubmit: "cleared by existing host",
      };
    },
  );

  await run(
    "S2/S3: dynamic labels, keyboard focus, inverted range, Cancel, Apply and Send payload",
    async () => {
      await reset();
      await arm("Plan Todo");
      const dynamic = await scope().getAttribute("aria-label");
      assert.match(
        dynamic,
        /^Change task schedule, \d{1,2} [A-Z][a-z]{2} – \d{1,2} [A-Z][a-z]{2}$/,
      );
      await text().fill("Only draft a proposed synthetic plan");
      const calendar = await page.evaluate(() => {
        const parts = Object.fromEntries(
          new Intl.DateTimeFormat("en-GB", {
            timeZone: "Asia/Kolkata",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          })
            .formatToParts(new Date())
            .filter((part) => part.type !== "literal")
            .map((part) => [part.type, part.value]),
        );
        const value = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, 1));
        const end = new Date(value);
        end.setUTCDate(10);
        const iso = (date) => date.toISOString().slice(0, 10);
        const full = (date) =>
          new Intl.DateTimeFormat("en-IN", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          }).format(date);
        const short = (date) =>
          new Intl.DateTimeFormat("en-IN", {
            day: "numeric",
            month: "short",
            timeZone: "UTC",
          }).format(date);
        return {
          start: iso(value),
          end: iso(end),
          startLabel: full(value),
          endLabel: full(end),
          rangeLabel: `${short(value)} – ${short(end)}`,
          singleLabel: `${short(value).replace(/^\d+/, String(Number(parts.day)))} ${parts.year}`,
        };
      });
      const selector = scope();
      const initialRange = await selector.getAttribute("aria-label");
      await selector.focus();
      await page.keyboard.press("Enter");
      const picker = page.getByRole("dialog", { name: "Schedule task", exact: true });
      const start = picker.getByRole("gridcell", { name: calendar.startLabel, exact: true });
      if (!(await start.isVisible()))
        await picker.getByRole("button", { name: "Previous month", exact: true }).click();
      await start.waitFor();
      await start.focus();
      await page.keyboard.press("ArrowRight");
      await picker.getByRole("button", { name: "Cancel", exact: true }).click();
      await picker.waitFor({ state: "hidden" });
      assert.equal(await picker.count(), 0);
      await page.waitForFunction(() =>
        document.activeElement?.getAttribute("aria-label")?.startsWith("Change task schedule,"),
      );
      assert.equal(await selector.getAttribute("aria-label"), initialRange);
      assert.equal(await text().inputValue(), "Only draft a proposed synthetic plan");
      await selector.click();
      await picker.waitFor({ state: "visible" });
      if (!(await start.isVisible()))
        await picker.getByRole("button", { name: "Previous month", exact: true }).click();
      await start.waitFor();
      // Selecting the later day first exercises the real picker's range normalization.
      await picker.getByRole("gridcell", { name: calendar.endLabel, exact: true }).click();
      await start.click();
      await shot("s3-todo-scope-desktop-light");
      await picker.getByRole("button", { name: "Apply", exact: true }).click();
      await picker.waitFor({ state: "hidden" });
      assert.equal(await picker.count(), 0);
      assert.equal(
        await selector.getAttribute("aria-label"),
        `Change task schedule, ${calendar.rangeLabel}`,
      );
      assert.equal(await page.evaluate(() => window.qaState.todoRun), null);
      assert.equal(await text().inputValue(), "Only draft a proposed synthetic plan");
      await shot("s2-todo-range-desktop-light");
      await send().click();
      await page.locator("[data-qa-todo-run]").waitFor();
      assert.deepEqual(await page.evaluate(() => window.qaState.todoRun), {
        prompt: "Only draft a proposed synthetic plan",
        date: calendar.start,
        endDate: calendar.end,
      });
      const submittedRange = await page.evaluate(() => window.qaState.todoRun);
      await selector.click();
      await picker.getByRole("button", { name: "Today", exact: true }).click();
      await picker.getByRole("button", { name: "Apply", exact: true }).click();
      await picker.waitFor({ state: "hidden" });
      assert.equal(
        await selector.getAttribute("aria-label"),
        `Change task schedule, ${calendar.singleLabel}`,
      );
      assert.deepEqual(await page.evaluate(() => window.qaState.todoRun), submittedRange);
      await shot("s2-todo-single-desktop-light");
      return {
        dynamic,
        range: `${calendar.start}/${calendar.end}`,
        visibleRange: calendar.rangeLabel,
        selection: "later end selected first, normalized on Apply",
        singleLabel: calendar.singleLabel,
        applyCalls: 0,
        focus: "restored to scope trigger",
        payload: "existing TodoToolRun",
      };
    },
  );

  await run(
    "Tool buttons and slash share searchable filtered keyboard commands; cancellation preserves drafts",
    async () => {
      await reset({ theme: "dark", width: 390, coarse: true, syntheticStorage: true });
      const paletteColors = async (theme) => {
        const evidence = await page.evaluate(() => {
          const popup = document
            .querySelector('input[role="combobox"][aria-label="Search tools"]')
            ?.closest('[role="dialog"]');
          const color = (element) => {
            const background = element ? getComputedStyle(element).backgroundColor : "missing";
            const canvas = document.createElement("canvas");
            canvas.width = 1;
            canvas.height = 1;
            const context = canvas.getContext("2d", { willReadFrequently: true });
            if (!context || !CSS.supports("color", background)) {
              return { background, rgb: null, alpha: 0, luminance: null };
            }
            // Rasterize the browser's resolved CSS color (including OKLCH) rather
            // than interpreting digits in a CSS Color 4 declaration as RGB.
            context.fillStyle = "#ff00ff";
            context.fillStyle = background;
            if (context.fillStyle === "#ff00ff" && background !== "#ff00ff") {
              return { background, rgb: null, alpha: 0, luminance: null };
            }
            context.clearRect(0, 0, 1, 1);
            context.fillRect(0, 0, 1, 1);
            const pixel = context.getImageData(0, 0, 1, 1).data;
            const rgb = [...pixel].slice(0, 3);
            return {
              background,
              rgb,
              alpha: pixel[3] / 255,
              luminance: rgb.reduce(
                (sum, channel, index) => sum + (channel / 255) * [0.299, 0.587, 0.114][index],
                0,
              ),
            };
          };
          return {
            darkClass: document.documentElement.classList.contains("dark"),
            app: color(document.body),
            palette: color(popup),
          };
        });
        assert.equal(evidence.darkClass, theme === "dark", JSON.stringify(evidence));
        for (const sample of [evidence.app, evidence.palette]) {
          assert(sample.rgb && sample.alpha > 0, JSON.stringify(evidence));
          assert.equal(typeof sample.luminance, "number", JSON.stringify(evidence));
          assert(
            theme === "dark" ? sample.luminance < 0.5 : sample.luminance > 0.5,
            JSON.stringify(evidence),
          );
        }
        return evidence;
      };
      await text().fill("Preserve this exact draft");
      await page.getByRole("button", { name: "Open tools", exact: true }).click();
      const buttonSearch = page.getByRole("combobox", { name: "Search tools", exact: true });
      await buttonSearch.waitFor();
      await buttonSearch.fill("m");
      await buttonSearch.fill("mock");
      assert.equal(await page.getByRole("option").count(), 2);
      await page.getByRole("option", { name: /^Add Mock/ }).waitFor();
      await page.getByRole("option", { name: /^Analyse Mocks/ }).waitFor();
      assert.equal(await buttonSearch.inputValue(), "mock");
      await page.getByRole("button", { name: "Open tools", exact: true }).click();
      await buttonSearch.waitFor({ state: "detached" });
      assert.equal(await text().inputValue(), "Preserve this exact draft");
      await page.getByRole("button", { name: "Open tools", exact: true }).click();
      await page.getByRole("option", { name: "Add Mock" }).waitFor();
      assert.equal(await buttonSearch.inputValue(), "");
      await buttonSearch.fill("mock");
      const mockOption = page.getByRole("option", { name: /^Add Mock/ });
      await mockOption.waitFor();
      const activeCommand = async () => {
        const active = await buttonSearch.getAttribute("aria-activedescendant");
        return {
          searchFocused: await buttonSearch.evaluate(
            (input) => input.ownerDocument.activeElement === input,
          ),
          active,
          selected: await mockOption.getAttribute("aria-selected"),
          expected: await mockOption.getAttribute("id"),
        };
      };
      let active = await activeCommand();
      assert(active.searchFocused && active.active && active.active === active.expected);
      assert.equal(active.selected, "true");
      const analyseOption = page.getByRole("option", { name: /^Analyse Mocks/ });
      const analyseId = await analyseOption.getAttribute("id");
      await buttonSearch.press("ArrowDown");
      assert.equal(await buttonSearch.inputValue(), "mock");
      active = await activeCommand();
      assert(active.searchFocused && active.active === analyseId);
      await buttonSearch.press("ArrowUp");
      active = await activeCommand();
      assert(active.searchFocused && active.active === active.expected);
      await shot("tools-button-filter-active-390-dark");
      const darkPalette = await paletteColors("dark");
      await buttonSearch.press("Enter");
      await page.locator('[data-composer-command-chip="add-mock"]').waitFor();
      assert.equal(await text().inputValue(), "Preserve this exact draft");
      assert.equal(await page.evaluate(() => window.qaState.chatSends.length), 0);
      await page.getByRole("button", { name: "Remove Add Mock tool", exact: true }).click();
      await page.locator('[data-composer-command-chip="add-mock"]').waitFor({ state: "detached" });
      assert.equal(await text().inputValue(), "Preserve this exact draft");
      // The next capture is explicitly light; do not carry the prior dark theme into it.
      await reset({ theme: "light", width: 390, coarse: true, syntheticStorage: true });
      await text().focus();
      await text().fill("/mock");
      const slashSearch = page.getByRole("combobox", { name: "Search tools", exact: true });
      await slashSearch.waitFor();
      await slashSearch.fill("nothing-matches");
      await page
        .getByRole("status", { name: undefined })
        .filter({ hasText: "No matching commands." })
        .waitFor();
      assert.equal(await page.getByRole("option").count(), 0);
      const lightPalette = await paletteColors("light");
      await shot("tools-no-results-390-light");
      await slashSearch.press("Enter");
      assert.equal(await page.evaluate(() => window.qaState.chatSends.length), 0);
      await slashSearch.press("Escape");
      assert.equal(await text().inputValue(), "/mock");
      await page.waitForFunction(
        () => document.activeElement === document.querySelector("textarea"),
      );
      await text().fill("Keep the raw draft");
      await text().evaluate((input) => {
        input.focus();
        input.setSelectionRange(9, 9);
      });
      assert.equal(await text().evaluate((input) => input.selectionStart), 9);
      const unprefixedDraft = await text().inputValue();
      const midTokenDraft = `${unprefixedDraft.slice(0, 9)}/${unprefixedDraft.slice(9)}`;
      await text().press("/");
      assert.equal(await text().inputValue(), midTokenDraft);
      await slashSearch.waitFor();
      const tokenStartQuery = await slashSearch.inputValue();
      assert.equal(tokenStartQuery, "");
      const midTokenFiltered = `${midTokenDraft.slice(0, 10)}mock${midTokenDraft.slice(10)}`;
      assert.equal(
        await slashSearch.evaluate((input) => input.ownerDocument.activeElement === input),
        true,
      );
      await slashSearch.fill("mock");
      assert.equal(await text().inputValue(), midTokenFiltered);
      await slashSearch.press("Escape");
      assert.equal(await text().inputValue(), midTokenDraft);
      await page.waitForFunction(
        () =>
          document.activeElement === document.querySelector("textarea") &&
          document.querySelector("textarea")?.selectionStart === 10 &&
          document.querySelector("textarea")?.selectionEnd === 10,
      );
      await page.keyboard.type("mock");
      await slashSearch.waitFor();
      await page.waitForFunction(
        (expected) => document.querySelector("textarea")?.value === expected,
        midTokenFiltered,
      );
      await slashSearch.press("ArrowDown");
      assert(await slashSearch.getAttribute("aria-activedescendant"));
      await page.locator("[data-ask-frame]").click({ position: { x: 8, y: 8 } });
      await page.getByRole("combobox", { name: "Search tools" }).waitFor({ state: "detached" });
      assert.equal(await text().inputValue(), midTokenFiltered);
      await page.getByRole("button", { name: "Open tools", exact: true }).click();
      await buttonSearch.fill("scorecard");
      assert.equal(await text().inputValue(), midTokenFiltered);
      await shot("tools-button-keyword-filter-390-light");
      const researchMock = page.getByRole("option", { name: /^Add Mock/ });
      await researchMock.waitFor();
      await researchMock.click();
      await text().waitFor();
      assert.equal(await text().inputValue(), midTokenFiltered);
      return {
        draft:
          "preserved through Escape, outside dismissal, in-context token cancellation and command search",
        palette: { dark: darkPalette, light: lightPalette },
      };
    },
  );

  await run(
    "Desktop/phone S1/S2/S3 light/dark: coarse hits, reduced motion, no overlaps or overflow",
    async () => {
      const captures = [];
      for (const [width, coarse, label] of [
        [1280, false, "desktop"],
        [320, true, "phone"],
      ]) {
        for (const theme of ["light", "dark"]) {
          await reset({ theme, width, coarse });
          await shot(`s1-chat-${label}-${theme}`);
          const chat = await rects();
          assert.equal(chat.page, width);
          assert.equal(chat.data.Send.width, 32);
          assert.equal(chat.reduced, true);
          if (coarse) assertCoarseHits(chat);
          await arm("Plan Todo");
          const geometry = await rects();
          assert.equal(geometry.coarse, coarse);
          assert.equal(geometry.dark, theme === "dark");
          assert.equal(geometry.page, width);
          for (const [name, nested] of Object.entries(geometry.nested))
            assert.ok(
              !nested || nested.scrollWidth <= nested.clientWidth + 1,
              `${name} horizontally overflows: ${JSON.stringify(nested)}`,
            );
          const selector = geometry.data["Schedule tasks"];
          const tools = geometry.targets.find((target) => target.accessibleName === "Open tools");
          assert.ok(tools, "the tools button is measured beside the capsule");
          assert.ok(
            selector.top < tools.visual.bottom && tools.visual.top < selector.bottom,
            `Todo schedule shares the tools row instead of wrapping: ${JSON.stringify({
              selector,
              tools: tools.visual,
            })}`,
          );
          assert.ok(selector.width <= 130, `the range trigger stays compact: ${selector.width}`);
          assert.equal(selector.height, 28);
          assert.equal(selector.parent.height, 36);
          assert.equal(selector.parent.paddingLeft, "2px");
          assert.equal(selector.parent.paddingTop, "2px");
          assert.equal(selector.parent.paddingBottom, "2px");
          assert.equal(geometry.data.Send.width, 28);
          if (coarse) {
            // Content-box pseudo metrics are not the real inset-derived hit area.
            assert.equal(selector.pseudo.top, "-8px");
            assertCoarseHits(geometry);
          }
          const picker = page.getByRole("dialog", { name: "Schedule task", exact: true });
          await scope().click();
          await picker.waitFor({ state: "visible" });
          await picker.getByRole("button", { name: "Next 7 days", exact: true }).click();
          await shot(`s3-todo-scope-${label}-${theme}`);
          const dialog = await picker.boundingBox();
          await picker.getByRole("button", { name: "Apply", exact: true }).click();
          await picker.waitFor({ state: "hidden" });
          await shot(`s2-todo-${label}-${theme}`);
          assert.ok(dialog.x >= 0 && dialog.x + dialog.width <= width);
          assert.equal(await page.evaluate(() => document.activeElement?.type), "button");
          captures.push({ label, theme, ...geometry, dialog, pickerApply: "Next 7 days" });
        }
      }
      return captures;
    },
  );

  await run(
    "Tab and focusout dismiss both tool-palette entries without stealing focus",
    async () => {
      const dialog = () => page.getByRole("dialog", { name: "Composer tools" });
      const search = () => page.getByRole("combobox", { name: "Search tools", exact: true });
      const focusLabel = () =>
        page.evaluate(() => ({
          tag: document.activeElement?.tagName,
          label: document.activeElement?.getAttribute("aria-label"),
          insidePalette: Boolean(document.activeElement?.closest('[role="dialog"]')),
        }));
      const exercise = async (entry, action) => {
        const prompt = entry === "button" ? "Preserve this exact draft" : "/mock";
        await reset({ width: 390, theme: "light", coarse: true });
        await text().fill(prompt);
        if (entry === "button") {
          await page.getByRole("button", { name: "Open tools", exact: true }).click();
        }
        await search().waitFor();
        await search().fill("mock");
        const option = page.getByRole("option", { name: /^Add Mock/ });
        await option.waitFor();
        // A focus move inside this surface is not leaving the palette.
        await option.evaluate((element) => element.focus());
        assert.equal(await dialog().count(), 1);
        assert.equal(await text().inputValue(), prompt);
        await search().focus();
        if (action === "tab") {
          await search().press("Tab");
          await page.waitForFunction(() => {
            const active = document.activeElement;
            const label = active?.getAttribute("aria-label");
            return (
              label === "Open tools" ||
              label === "Send" ||
              label === "Add attachments" ||
              active?.tagName === "TEXTAREA"
            );
          });
        } else {
          // Focus alone, not the outside pointerdown handler, must close the palette.
          await page.getByRole("button", { name: "Add attachments", exact: true }).focus();
        }
        await search().waitFor({ state: "detached" });
        assert.equal(await text().inputValue(), prompt);
        const focused = await focusLabel();
        assert.equal(focused.insidePalette, false);
        if (action === "tab") {
          // Either the originating control regains focus, as in the existing
          // menu, or native Tab advances to the next relevant form control.
          // A detached portal must never leave focus on body.
          const appropriate =
            entry === "button"
              ? focused.label === "Open tools" || focused.label === "Send"
              : focused.tag === "TEXTAREA" || focused.label === "Add attachments";
          assert.equal(appropriate, true, JSON.stringify(focused));
        } else {
          assert.equal(focused.tag, "BUTTON");
          assert.equal(focused.label, "Add attachments");
        }
        return { prompt, focused, action };
      };
      return {
        buttonTab: await exercise("button", "tab"),
        buttonBlur: await exercise("button", "blur"),
        slashTab: await exercise("slash", "tab"),
        slashBlur: await exercise("slash", "blur"),
      };
    },
  );
  await run("Ordinary motion is animated; reduced motion removes panel transitions", async () => {
    await reset();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await arm("Plan Todo");
    await scope().click();
    const picker = page.getByRole("dialog", { name: "Schedule task", exact: true });
    await picker.waitFor({ state: "visible" });
    const animated = await picker.evaluate(
      (element) => getComputedStyle(element).transitionProperty,
    );
    assert.match(animated, /clip-path/);
    await picker.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await scope().click();
    const reduced = await picker.evaluate(
      (element) => getComputedStyle(element).transitionProperty,
    );
    assert.equal(reduced, "none");
    return { animated, reduced };
  });
  // Keep the existing context-owned CDP session until the browser closes.
  // Re-toggling coarse pointer emulation must not depend on a detached target.
  const addAttachments = () => page.getByRole("button", { name: "Add attachments", exact: true });
  async function enableSyntheticStorage() {
    await page.evaluate(() => window.qaState.setSyntheticStorageEnabled(true));
    await page.waitForFunction(
      () =>
        document.querySelector("[data-qa-harness]")?.getAttribute("data-qa-synthetic-storage") ===
        "true",
    );
  }

  await run(
    "Entrance motion: menu rises out of its trigger, tray folds down with staggered chips, chip surfaces from the border, scope capsule morphs; reduced motion removes it",
    async () => {
      const observe = async () => {
        await page.getByRole("button", { name: "Open tools", exact: true }).click();
        const menu = page.getByRole("dialog", { name: "Composer tools" });
        await menu.waitFor({ state: "visible" });
        const menuMotion = await menu.evaluate((element) => {
          const style = getComputedStyle(element);
          return {
            transition: style.transitionProperty,
            originY: Number.parseFloat(style.transformOrigin.split(" ")[1] ?? "0"),
            height: element.offsetHeight,
          };
        });
        await page.keyboard.press("Escape");
        await menu.waitFor({ state: "detached" });

        await addAttachments().click();
        const tray = page.getByRole("dialog", { name: "Attachment sources", exact: true });
        await tray.waitFor({ state: "visible" });
        const trayMotion = await tray.evaluate((element) => {
          const fold = element.parentElement?.parentElement;
          const chips = [...element.querySelectorAll("[data-fold-stagger]")];
          return {
            foldTransition:
              fold instanceof HTMLElement ? getComputedStyle(fold).transitionProperty : null,
            foldOpen: fold instanceof HTMLElement && fold.hasAttribute("data-fold-open"),
            chips: chips.map((chip) => {
              const style = getComputedStyle(chip);
              return {
                name: style.animationName,
                delay: style.animationDelay,
                duration: style.animationDuration,
              };
            }),
          };
        });
        await page.keyboard.press("Escape");
        await page.waitForFunction(
          () =>
            document
              .querySelector('button[aria-label="Add attachments"]')
              ?.getAttribute("aria-expanded") === "false",
        );

        await arm("Plan Todo");
        const chipMotion = await page.evaluate(() => {
          const slot = document.querySelector("[data-composer-tool-corner]");
          const chip = document.querySelector('[data-composer-command-chip="plan-todo"]');
          const reveal = document.querySelector("[data-composer-scope-reveal]");
          if (!slot || !chip || !reveal) return null;
          const slotStyle = getComputedStyle(slot);
          const chipStyle = getComputedStyle(chip);
          const revealStyle = getComputedStyle(reveal);
          return {
            slotTransition: slotStyle.transitionProperty,
            chipAnimation: chipStyle.animationName,
            revealTransition: revealStyle.transitionProperty,
            revealColumns: revealStyle.gridTemplateColumns,
          };
        });
        return { menuMotion, trayMotion, chipMotion };
      };

      await reset({ width: 390, theme: "light" });
      await page.emulateMedia({ reducedMotion: "no-preference" });
      const animated = await observe();
      assert.match(
        animated.menuMotion.transition,
        /translate/,
        `the menu rises out of its trigger: ${JSON.stringify(animated)}`,
      );
      assert.ok(
        Math.abs(animated.menuMotion.originY - animated.menuMotion.height) <= 1,
        `the menu grows from the middle of its bottom edge: ${JSON.stringify(animated)}`,
      );
      assert.match(
        animated.trayMotion.foldTransition ?? "",
        /grid-template-rows/,
        JSON.stringify(animated),
      );
      assert.equal(animated.trayMotion.foldOpen, true, JSON.stringify(animated));
      assert.deepEqual(
        animated.trayMotion.chips.map((chip) => chip.name),
        ["ui-tray-chip-in", "ui-tray-chip-in"],
        JSON.stringify(animated),
      );
      assert.notEqual(
        animated.trayMotion.chips[0].delay,
        animated.trayMotion.chips[1].delay,
        "the two chips rise one after the other",
      );
      assert.match(
        animated.chipMotion?.slotTransition ?? "",
        /translate/,
        JSON.stringify(animated),
      );
      assert.equal(animated.chipMotion?.chipAnimation, "none", JSON.stringify(animated));
      assert.match(
        animated.chipMotion?.revealTransition ?? "",
        /grid-template-columns/,
        JSON.stringify(animated),
      );

      await reset({ width: 390, theme: "light" });
      const reduced = await observe();
      assert.equal(reduced.menuMotion.transition, "none", JSON.stringify(reduced));
      assert.equal(reduced.trayMotion.foldTransition, "none", JSON.stringify(reduced));
      for (const chip of reduced.trayMotion.chips) {
        assert.equal(
          chip.name,
          "none",
          `reduced motion removes the chip rise: ${JSON.stringify(chip)}`,
        );
      }
      assert.equal(reduced.chipMotion?.slotTransition, "none", JSON.stringify(reduced));
      assert.equal(reduced.chipMotion?.revealTransition, "none", JSON.stringify(reduced));
      return { animated, reduced };
    },
  );

  await run("File sources render as two chips in one row", async () => {
    const geometry = [];
    for (const width of [320, 390, 1280]) {
      await reset({ width, theme: "light" });
      await enableSyntheticStorage();
      await addAttachments().click();
      await page.getByRole("dialog", { name: "Attachment sources" }).waitFor();
      const sources = await page.evaluate(() => {
        const root = document.querySelector('[role="dialog"][aria-label="Attachment sources"]');
        const row = root?.querySelector("button[aria-label='Upload files']")?.parentElement;
        const buttons = [...(row?.querySelectorAll("button") ?? [])];
        return {
          panelRect: root ? root.getBoundingClientRect().toJSON() : null,
          rowRect: row ? row.getBoundingClientRect().toJSON() : null,
          chips: buttons.map((button) => {
            const rect = button.getBoundingClientRect();
            const label = button.querySelector("span");
            const labelRects = label?.getClientRects() ?? [];
            return {
              name: button.getAttribute("aria-label"),
              text: button.textContent?.trim(),
              left: Math.round(rect.left),
              top: Math.round(rect.top),
              width: Math.round(rect.width),
              height: Math.round(rect.height),
              lines: labelRects.length,
              clipped: Boolean(label && label.scrollWidth > label.clientWidth + 1),
            };
          }),
          documentWidth: document.documentElement.scrollWidth,
          recentRequests: window.qaState.syntheticStorage?.recentRequests?.length ?? 0,
          recentQueries: window.qaState.syntheticStorage?.recentRequests ?? [],
          checkboxes: root?.querySelectorAll('[role="checkbox"]').length ?? 0,
          cameraButtons: root?.querySelectorAll('button[aria-label="Camera"]').length ?? 0,
          cameraInputs:
            root?.querySelectorAll('input[aria-label="Camera native file choice"]').length ?? 0,
        };
      });
      assert.equal(sources.documentWidth, width, `${width}: no horizontal overflow`);
      assert.equal(sources.chips.length, 2, JSON.stringify(sources));
      assert.deepEqual(
        sources.chips.map((chip) => chip.name),
        ["Upload files", "Cloud files"],
        JSON.stringify(sources),
      );
      for (const chip of sources.chips) {
        assert.equal(chip.text, chip.name, JSON.stringify(chip));
        assert.equal(
          chip.top,
          sources.chips[0].top,
          `${width}: one row ${JSON.stringify(sources)}`,
        );
        assert.equal(chip.height, 44, `${width}: ${chip.name} keeps its 44px target`);
        assert.equal(chip.lines, 1, `${width}: ${chip.name} stays on one line`);
        assert.equal(chip.clipped, false, `${width}: ${chip.name} label is not truncated`);
        assert(
          Math.abs(chip.width - sources.chips[0].width) <= 1,
          `${width}: ${chip.name} shares the row evenly ${JSON.stringify(sources)}`,
        );
      }
      assert.ok(
        sources.chips[0].left < sources.chips[1].left,
        `${width}: ${JSON.stringify(sources)}`,
      );
      assert(
        Math.abs(sources.chips[0].left - Math.round(sources.rowRect.left)) <= 1,
        `${width}: the first chip starts at the row edge ${JSON.stringify(sources)}`,
      );
      assert(
        Math.abs(
          sources.chips[1].left + sources.chips[1].width - Math.round(sources.rowRect.right),
        ) <= 1,
        `${width}: the last chip ends at the row edge with no trailing gap ${JSON.stringify(sources)}`,
      );
      assert(
        Math.abs(sources.chips[1].left - (sources.chips[0].left + sources.chips[0].width) - 8) <= 1,
        `${width}: the chips keep the 8px gap ${JSON.stringify(sources)}`,
      );
      const panel = sources.panelRect;
      const firstChip = sources.chips[0];
      const lastChip = sources.chips[1];
      const topInset = Math.round(firstChip.top - panel.top);
      const bottomInset = Math.round(panel.bottom - (firstChip.top + firstChip.height));
      const leftInset = Math.round(firstChip.left - panel.left);
      const rightInset = Math.round(panel.right - (lastChip.left + lastChip.width));
      assert.equal(
        topInset,
        bottomInset,
        `${width}: the tray panel pads top and bottom evenly ${JSON.stringify({ panel, topInset, bottomInset })}`,
      );
      assert.equal(
        leftInset,
        rightInset,
        `${width}: the tray panel pads left and right evenly ${JSON.stringify({ panel, leftInset, rightInset })}`,
      );
      assert.equal(
        topInset,
        leftInset,
        `${width}: the tray panel pads all sides evenly ${JSON.stringify({ panel, topInset, leftInset })}`,
      );
      assert.equal(
        sources.recentQueries.filter((request) => request.enabled).length,
        0,
        `${width}: opening the tray fetches no cloud list ${JSON.stringify(sources.recentQueries)}`,
      );
      assert.equal(sources.checkboxes, 0, `${width}: no inline recent selection list`);
      assert.equal(sources.cameraButtons, 0, `${width}: camera source stays removed`);
      assert.equal(sources.cameraInputs, 0, `${width}: no camera capture input`);
      geometry.push({ width, chips: sources.chips });
      await shot(`file-source-chips-${width}-light`);
    }
    return geometry;
  });

  await run("Storage-unavailable tray stays local with no cloud fetch", async () => {
    await reset({ width: 1280, theme: "dark" });
    const surfaceBefore = await page.evaluate(
      () => window.qaState.syntheticStorage?.uploadSurface?.length ?? 0,
    );
    await addAttachments().click();
    await page.getByRole("dialog", { name: "Attachment sources" }).waitFor();
    await page.getByText("Cloud Storage is not set up on this deployment.").waitFor();
    assert.equal(
      await page.getByRole("button", { name: "Cloud files", exact: true }).isDisabled(),
      true,
    );
    assert.equal(
      await page.getByRole("button", { name: "Upload files", exact: true }).isEnabled(),
      true,
    );
    const observation = await page.evaluate(() => ({
      queries: window.qaState.syntheticStorage?.recentRequests ?? [],
      surface: window.qaState.syntheticStorage?.uploadSurface ?? [],
      recentItems: document.querySelectorAll(
        '[role="dialog"][aria-label="Attachment sources"] [role="checkbox"], [role="dialog"][aria-label="Attachment sources"] [title*=" ·"]',
      ).length,
      blockedRequests: window.qaState.blockedRequests,
    }));
    assert.equal(
      observation.queries.filter((request) => request.enabled || request.withTree).length,
      0,
      "the tray never queries recent cloud files",
    );
    assert.equal(
      observation.surface.length,
      surfaceBefore,
      "opening the tray registers no upload surface",
    );
    assert.equal(observation.recentItems, 0, "no recent files list is rendered inline");
    assert.deepEqual(observation.blockedRequests, []);
    await shot("default-storage-unavailable-1280-dark");
    return observation;
  });

  await run(
    "Full-picker action reaches the real callback boundary with actual selected files",
    async () => {
      await reset({ width: 1280, theme: "light" });
      await addAttachments().click();
      await enableSyntheticStorage();
      await page.getByRole("button", { name: "Cloud files", exact: true }).click();
      const dialog = page.getByRole("dialog", {
        name: "Cloud file choices (synthetic)",
        exact: true,
      });
      await dialog.waitFor();
      await dialog.getByRole("checkbox", { name: "Select scorecard.png", exact: true }).click();
      await dialog.getByRole("button", { name: "Add 1 to message", exact: true }).click();
      await dialog.waitFor({ state: "detached" });
      await page
        .locator("[data-attachment-chip]")
        .getByText("scorecard", { exact: true })
        .waitFor();
      assert.match(
        (await page.locator("[data-attachment-chip]").first().textContent()) ?? "",
        /PNG · /,
        "the extension stays on the sub-line",
      );
      const chosen = await page.evaluate(() => window.qaState.syntheticStorage?.recentAdds);
      assert.equal(chosen?.length, 1);
      assert.deepEqual(
        chosen?.[0]?.map((file) => file.id),
        ["synthetic-recent-image"],
      );
      await shot("full-picker-callback-1280-light");
      return { chosenIds: chosen?.[0]?.map((file) => file.id), liveStorageVerified: false };
    },
  );

  await run("Vision capability gates media, not the readable Document source", async () => {
    await reset({ width: 390, theme: "light" });
    await page.evaluate(() => window.qaState.syntheticStorage.setSyntheticVision(false));
    await page.waitForFunction(() => window.qaState.syntheticStorage?.visionEnabled === false);
    await addAttachments().click();
    await page.getByRole("dialog", { name: "Attachment sources" }).waitFor();
    await page
      .getByText(
        "Image input is off. Turn it on in Settings → AI provider. Documents can still be attached.",
        { exact: true },
      )
      .waitFor();
    assert.equal(await page.getByRole("button", { name: /^(Photo|Document|Camera)$/ }).count(), 0);
    assert.equal(await page.getByLabel("Camera native file choice", { exact: true }).count(), 0);
    const uploadInput = page.getByLabel("Upload files native file choice", { exact: true });
    assert.equal(await uploadInput.isEnabled(), true);
    assert.equal(await uploadInput.getAttribute("capture"), null);
    assert.match((await uploadInput.getAttribute("accept")) ?? "", /\.pdf/);
    assert.doesNotMatch((await uploadInput.getAttribute("accept")) ?? "", /image/);
    await shot("vision-disabled-document-390-light");
    return { imageSourcesHidden: true, documentInputEnabled: true };
  });

  await run("Upload files choice reaches the existing preparation path", async () => {
    await reset({ width: 320, theme: "dark" });
    await addAttachments().click();
    const upload = page.getByLabel("Upload files native file choice", { exact: true });
    await upload.waitFor({ state: "attached" });
    assert.equal(await upload.getAttribute("capture"), null);
    await upload.setInputFiles({
      name: "upload.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        "base64",
      ),
    });
    await page.locator("[data-attachment-chip]").getByText("upload", { exact: true }).waitFor();
    await addAttachments().click();
    await page.getByRole("dialog", { name: "Attachment sources" }).waitFor({ state: "detached" });
    assert.equal(await page.getByRole("button", { name: /Remove upload\.png/ }).count(), 1);
    await shot("upload-file-prepared-320-dark");
    return {
      captureAttribute: null,
      fileChoicePrepared: true,
      cameraOptionRemoved: true,
    };
  });

  await run("Uploading chip shows the provider's fraction until the upload lands", async () => {
    await reset({ width: 390, theme: "light" });
    await enableSyntheticStorage();
    await page.evaluate(() => {
      const qa = window.qaState;
      qa.syntheticStorage ??= {
        recentRequests: [],
        recentAdds: [],
        uploadSurface: [],
        uploadStarts: [],
        failNextUpload: false,
      };
      qa.syntheticStorage.holdUploads = { progress: 0.42 };
    });
    await addAttachments().click();
    const upload = page.getByLabel("Upload files native file choice", { exact: true });
    await upload.waitFor({ state: "attached" });
    await upload.setInputFiles({
      name: "upload.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        "base64",
      ),
    });
    const chip = page
      .getByRole("button", { name: "Remove upload.png", exact: true })
      .locator("xpath=..");
    await chip.waitFor();
    await page.waitForFunction(() => {
      const ring = document.querySelector(
        '[role="group"][aria-label^="Attachments"] svg circle:last-child',
      );
      if (!(ring instanceof SVGCircleElement)) return false;
      const circumference = 2 * Math.PI * 16;
      const fraction = 1 - Number(ring.getAttribute("stroke-dashoffset")) / circumference;
      return Math.abs(fraction - 0.42) < 0.01;
    });
    const uploading = await chip.evaluate((root) => {
      const ring = root.querySelector("svg circle:last-child");
      const circumference = 2 * Math.PI * 16;
      const digits = [...root.querySelectorAll("span.invisible")]
        .map((span) => span.textContent ?? "")
        .join("");
      const svg = root.querySelector("svg");
      return {
        spoken: root.querySelector('[role="status"]')?.textContent ?? "",
        fraction:
          ring === null ? null : 1 - Number(ring.getAttribute("stroke-dashoffset")) / circumference,
        ringOpacity: svg ? getComputedStyle(svg).opacity : null,
        percent: digits,
      };
    });
    assert.equal(uploading.spoken, "Uploading upload.png");
    assert.equal(uploading.percent, "42");
    assert.ok(
      uploading.fraction !== null && Math.abs(uploading.fraction - 0.42) < 0.01,
      `the ring follows the reported fraction ${JSON.stringify(uploading)}`,
    );
    assert.equal(uploading.ringOpacity, "1");
    await shot("upload-progress-chip-390-light");
    await page.evaluate(() => {
      const storage = window.qaState.syntheticStorage;
      storage.holdUploads?.release?.();
      delete storage.holdUploads;
    });
    await page.getByText("upload.png is ready", { exact: true }).waitFor();
    const settled = await chip.evaluate((root) => ({
      spoken: root.querySelector('[role="status"]')?.textContent ?? "",
    }));
    assert.equal(settled.spoken, "upload.png is ready");
    return { uploading, settled };
  });

  await run(
    "Attachment chips print the stem only, keep the extension on the sub-line, and truncate by device width",
    async () => {
      const pdfName = "class-12-physics-electrostatics-notes.pdf";
      const csvName = "chapter-4-ratios-practice-set.csv";
      const observed = {};
      for (const width of [390, 1280]) {
        await reset({ width, theme: "light" });
        await enableSyntheticStorage();
        await addAttachments().click();
        const upload = page.getByLabel("Upload files native file choice", { exact: true });
        await upload.waitFor({ state: "attached" });
        await upload.setInputFiles({
          name: pdfName,
          mimeType: "application/pdf",
          buffer: Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n"),
        });
        await page.getByText(`${pdfName} is ready`, { exact: true }).waitFor();
        await upload.setInputFiles({
          name: csvName,
          mimeType: "text/csv",
          buffer: Buffer.from("question,answer\n1,1\n"),
        });
        await page.getByText(`${csvName} is ready`, { exact: true }).waitFor();
        await addAttachments().click();

        const chips = await page.locator("[data-attachment-chip]").evaluateAll((roots) =>
          roots.map((root) => {
            const title = root.querySelector("[title]");
            const glyph = root.querySelector(".animated-icon");
            return {
              title: title?.textContent ?? "",
              hoverTitle: title?.getAttribute("title") ?? "",
              maxWidth: title ? getComputedStyle(title).maxWidth : "",
              label: root.textContent ?? "",
              thumbs: root.querySelectorAll("img").length,
              glyph: glyph?.getAttribute("class") ?? "",
              glyphPath: Array.from(glyph?.querySelectorAll("path") ?? [])
                .map((path) => path.getAttribute("d") ?? "")
                .join("|")
                .slice(0, 120),
              width: root.getBoundingClientRect().width,
            };
          }),
        );
        assert.equal(chips.length, 2, `two chips at ${width}: ${JSON.stringify(chips)}`);
        const [pdfChip, csvChip] = chips;
        assert.equal(pdfChip.title, "class-12-physics-electrostatics-notes");
        assert.equal(pdfChip.hoverTitle, pdfName, "the hover title keeps the whole name");
        assert.match(pdfChip.label, /PDF · /, "the sub-line still prints the extension");
        assert.equal(csvChip.title, "chapter-4-ratios-practice-set");
        assert.match(csvChip.label, /CSV · /);
        assert.equal(pdfChip.thumbs, 0, "a signed PDF URL never renders as an image");
        assert.equal(csvChip.thumbs, 0, "a CSV keeps its table glyph, not a thumbnail");
        assert.match(pdfChip.glyph, /animated-icon/);
        assert.match(csvChip.glyph, /animated-icon/);
        assert.notEqual(
          pdfChip.glyphPath,
          csvChip.glyphPath,
          "a CSV reads as a table, a PDF as a page",
        );
        assert.ok(
          pdfChip.width <= 260 && csvChip.width <= 260,
          `chips stay within the 260px cap at ${width}: ${JSON.stringify(chips)}`,
        );
        observed[width] = {
          maxWidth: pdfChip.maxWidth,
          widths: chips.map((chip) => Math.round(chip.width)),
        };
        await shot(`attachment-chip-stem-${width}-light`);
      }
      assert.notEqual(
        observed[390].maxWidth,
        observed[1280].maxWidth,
        "the title's truncation budget grows with the viewport",
      );
      assert.ok(
        Number.parseFloat(observed[1280].maxWidth) > Number.parseFloat(observed[390].maxWidth),
        `desktop shows more of the name: ${JSON.stringify(observed)}`,
      );
      return observed;
    },
  );

  await run(
    "One corner opens Todo or the real Mock palette; removal preserves the draft",
    async () => {
      await reset({ width: 320, theme: "light" });
      await text().fill("Keep this raw draft");
      await arm("Plan Todo");
      assert.equal(await page.locator("[data-composer-command-chip]").count(), 1);
      await page.getByRole("button", { name: "Open Plan Todo tool options", exact: true }).click();
      await page.getByRole("dialog", { name: "Schedule task", exact: true }).waitFor();
      await shot("todo-top-corner-open-320-light");
      await page
        .getByRole("dialog", { name: "Schedule task", exact: true })
        .getByRole("button", { name: "Cancel", exact: true })
        .click();
      assert.equal(await text().inputValue(), "Keep this raw draft");
      await page.getByRole("button", { name: "Remove Plan Todo tool", exact: true }).click();
      assert.equal(await text().inputValue(), "Keep this raw draft");
      await arm("Add Mock");
      await page.getByRole("button", { name: "Open Add Mock tool options", exact: true }).click();
      await page.getByRole("combobox", { name: "Search tools", exact: true }).waitFor();
      await page.getByRole("option", { name: /^Add Mock/ }).waitFor();
      await page.getByRole("option", { name: /^Plan Todo/ }).waitFor();
      assert.equal(await page.locator("[data-composer-command-chip]").count(), 1);
      const mockFocus = await page.evaluate(() => ({
        focus: document.activeElement?.getAttribute("aria-label"),
        activeOption: document.activeElement?.getAttribute("aria-activedescendant"),
      }));
      assert.equal(mockFocus.focus, "Search tools");
      assert(mockFocus.activeOption);
      await shot("mock-top-corner-palette-320-light");
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Remove Add Mock tool", exact: true }).click();
      assert.equal(await text().inputValue(), "Keep this raw draft");
      return { todoControlledOpen: true, mockOpensSupportedPalette: true, rawDraftPreserved: true };
    },
  );

  for (const [width, theme] of [
    [320, "light"],
    [390, "dark"],
    [1280, "light"],
  ]) {
    await run(`Physical 44px coarse geography: ${width}px ${theme}`, async () => {
      await reset({ width, theme, coarse: true });
      const expandedPrimaryHits = new Map(
        (await rects()).targets.map((target) => [target.name, target.hit]),
      );
      assertCoarseHits(await rects());
      await addAttachments().click();
      await enableSyntheticStorage();
      const measured = await assertVisibleCoarseControls(
        '[role="dialog"][aria-label="Attachment sources"]',
      );
      const selectedNames = measured.targets.map((target) => target.name);
      assert(selectedNames.includes("Upload files"), JSON.stringify(selectedNames));
      assert(selectedNames.includes("Cloud files"), JSON.stringify(selectedNames));
      const geometry = await page.evaluate(() => {
        const container = (selector) => {
          const element = document.querySelector(selector);
          return { clientWidth: element.clientWidth, scrollWidth: element.scrollWidth };
        };
        return {
          coarse: matchMedia("(pointer: coarse)").matches,
          reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
          dark: document.documentElement.classList.contains("dark"),
          documentWidth: document.documentElement.scrollWidth,
          frame: container("[data-ask-frame]"),
          main: container("[data-ask-main]"),
          dock: container("[data-composer-dock]"),
        };
      });
      assert(geometry.coarse && geometry.reduced);
      assert.equal(geometry.dark, theme === "dark");
      assert.equal(geometry.documentWidth, width);
      function assertTargets(targets, stage) {
        assert(targets.length > 0, `${stage}: missing visible controls`);
        const hitBoxes = targets
          .map((target) => {
            const primary = expandedPrimaryHits.get(target.name);
            const box = primary ??
              target.hit ?? {
                left: target.x,
                right: target.x + target.width,
                top: target.y,
                bottom: target.y + target.height,
              };
            return { target, box };
          })
          .filter(
            ({ target, box }, index, all) =>
              all.findIndex(
                (entry) =>
                  entry.target.name === target.name &&
                  entry.box.left === box.left &&
                  entry.box.right === box.right &&
                  entry.box.top === box.top &&
                  entry.box.bottom === box.bottom,
              ) === index,
          );
        for (const { target, box: hit } of hitBoxes) {
          assert(
            hit.width >= 44 && hit.height >= 44,
            `${stage}: ${target.name} is not a physical 44px target: ${JSON.stringify(target)}`,
          );
          assert(target.centerHit === true, `${stage}: ${target.name}: ${target.centerHit}`);
          assert(target.fontSize >= 12, `${target.name} falls below the readable floor`);
          for (const { target: other } of hitBoxes) {
            if (target === other) continue;
            const otherHit = expandedPrimaryHits.get(other.name) ??
              other.hit ?? {
                left: other.x,
                right: other.x + other.width,
                top: other.y,
                bottom: other.y + other.height,
              };
            assert(
              hit.right <= otherHit.left ||
                otherHit.right <= hit.left ||
                hit.bottom <= otherHit.top ||
                otherHit.bottom <= hit.top,
              `${stage}: ${target.name} overlaps ${other.name}`,
            );
          }
        }
      }
      assertTargets([...measured.targets], `sources + composer ${width}`);
      await shot(`coarse-sources-${width}-${theme}`);
      await page.getByRole("dialog", { name: "Attachment sources" }).press("Escape");
      await page.getByRole("dialog", { name: "Attachment sources" }).waitFor({ state: "hidden" });
      const controls = await assertVisibleCoarseControls("form");
      assertTargets(controls.targets, `composer ${width}`);
      await arm("Add Mock");
      const closeAttachments = addAttachments();
      if ((await closeAttachments.getAttribute("aria-expanded")) === "true") {
        await closeAttachments.click();
        await closeAttachments.waitFor({ state: "hidden" });
      }
      const cornerGeometry = await page
        .locator("[data-composer-command-chip]")
        .evaluate((group) => {
          const px = (value) =>
            value === "auto" || value === "none" ? 0 : Number.parseFloat(value);
          const rectData = (rect) => ({
            left: rect.left,
            right: rect.right,
            top: rect.top,
            bottom: rect.bottom,
            width: rect.width,
            height: rect.height,
          });
          const visual = rectData(group.getBoundingClientRect());
          const targets = [...group.querySelectorAll("button")].map((element) => {
            const rect = element.getBoundingClientRect();
            const after = getComputedStyle(element, "::after");
            // Pseudo hit rectangles use per-side insets: the corner chip expands
            // vertically and lets Remove grow into the trailing gutter.
            const inset = {
              top: px(after.top),
              right: px(after.right),
              bottom: px(after.bottom),
              left: px(after.left),
            };
            const hit = {
              left: rect.left + inset.left,
              right: rect.right - inset.right,
              top: rect.top + inset.top,
              bottom: rect.bottom - inset.bottom,
            };
            return {
              name: element.getAttribute("aria-label"),
              visual: rectData(rect),
              hit: { ...hit, width: hit.right - hit.left, height: hit.bottom - hit.top },
              inset,
            };
          });
          const promptTop = document
            .querySelector('textarea[aria-label="Ask the agent, / for commands, @ for files"]')
            .getBoundingClientRect().top;
          const topPoint = document.elementFromPoint(
            visual.left + visual.width / 2,
            visual.top + 4,
          );
          return {
            visual,
            targets,
            promptTop,
            pillTopVisible: Boolean(topPoint?.closest("[data-composer-command-chip]")),
            documentWidth: document.documentElement.scrollWidth,
          };
        });
      assert.equal(cornerGeometry.documentWidth, width);
      assert.equal(
        cornerGeometry.visual.height,
        20,
        `the floating tool pill stays compact: ${JSON.stringify(cornerGeometry)}`,
      );
      assert.equal(
        cornerGeometry.pillTopVisible,
        true,
        `the tool pill must not be clipped by the composer frame: ${JSON.stringify(cornerGeometry)}`,
      );
      assert(
        cornerGeometry.visual.bottom <= cornerGeometry.promptTop,
        `the tool pill must not cover the prompt: ${JSON.stringify(cornerGeometry)}`,
      );
      for (const target of cornerGeometry.targets) {
        assert.equal(
          target.visual.height,
          20,
          `visible control stays compact: ${JSON.stringify(target)}`,
        );
        assert(
          target.hit.width >= 44 && target.hit.height >= 44,
          `coarse pointer gets a 44px hit area: ${JSON.stringify(target)}`,
        );
      }
      const [cornerPrimary, cornerRemove] = cornerGeometry.targets;
      assert(cornerRemove.hit.left - cornerPrimary.hit.right >= 0);
      await shot(`coarse-tool-corner-${width}-${theme}`);
      await page.getByRole("button", { name: "Open Add Mock tool options", exact: true }).click();
      const cornerSearch = page.getByRole("combobox", { name: "Search tools", exact: true });
      await cornerSearch.waitFor();
      await cornerSearch.fill("score");
      await page.getByRole("option", { name: /^Add Mock\b/ }).waitFor();
      const cornerSearchControls = (
        await assertVisibleCoarseControls('[role="dialog"][aria-label="Composer tools"]')
      ).targets;
      assert(cornerSearchControls.some((target) => target.name.startsWith("Add Mock")));
      assertTargets([...cornerSearchControls], `corner search ${width}`);
      await shot(`coarse-corner-search-${width}-${theme}`);
      await page.keyboard.press("Escape");
      return {
        sources: selectedNames,
        cornerGeometry,
        cornerSearchControls,
      };
    });
  }
  const report = {
    baseRevision: revision,
    sourceDiffHash,
    selectedCases: caseFilter ?? null,
    surface:
      "Real controlled AskView, AnalysisDataPicker, DateRangePicker and Todo/Mock/Analyse run host seams; synthetic provider, cloud-query/upload surfaces and picker callback only; no owner-scoped or live-storage verification",
    results,
    environment: {
      timezone: "Asia/Kolkata",
      engine: "system Chromium",
      network: "intercepted local bundle only",
    },
    consoleProblems,
    blockedLiveChecks: [
      "signed-in /ask routing",
      "live AI/provider responses",
      "database study-plan writes and review save",
      "cloud/blob uploads, owner-scoped recent queries, provider capabilities, and full CloudPickerSheet/storage transport",
      "physical touch, hardware IME, screen readers, Firefox and WebKit",
    ],
    limitations:
      "System Chromium with synthetic inputs; not a live service or real-device certification.",
  };
  await writeFile(path.join(artifactRoot, "browser-report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (results.some((result) => !result.pass)) process.exitCode = 1;
}
