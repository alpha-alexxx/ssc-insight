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
      : page.locator('[data-composer-command-chip="add-mock"]').waitFor({ state: "visible" }));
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
      assert.equal(await page.getByRole("option").count(), 1);
      await page.getByRole("option", { name: /^Add Mock/ }).waitFor();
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
      await buttonSearch.press("ArrowDown");
      assert.equal(await buttonSearch.inputValue(), "mock");
      await buttonSearch.press("ArrowUp");
      await buttonSearch.press("ArrowDown");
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
      () => window.qaState.syntheticStorage?.recentRequests.at(-1)?.enabled === true,
    );
  }

  await run("File sources render as two squared chips in one row", async () => {
    for (const width of [320, 390, 1280]) {
      await reset({ width, theme: "light" });
      await addAttachments().click();
      await enableSyntheticStorage();
      const sources = await page.evaluate(() => {
        const root = document.querySelector('[role="dialog"][aria-label="Attachment sources"]');
        return ["Upload files", "Cloud files"].map((name) => {
          const button = root?.querySelector(`button[aria-label="${name}"]`);
          if (!(button instanceof HTMLElement)) return { name, missing: true };
          const rect = button.getBoundingClientRect();
          return {
            name,
            left: Math.round(rect.left),
            top: Math.round(rect.top),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
            text: button.textContent?.trim(),
          };
        });
      });
      for (const source of sources) {
        assert.ok(!("missing" in source), `${width}: missing ${source.name}`);
        assert.equal(source.width, 72, JSON.stringify(source));
        assert.equal(source.height, 72, JSON.stringify(source));
        assert.equal(source.top, sources[0].top, `${width}: ${JSON.stringify(sources)}`);
        assert.equal(source.text, source.name, JSON.stringify(source));
      }
      assert.ok(sources[0].left < sources[1].left, `${width}: ${JSON.stringify(sources)}`);
      assert.equal(
        await page.getByRole("button", { name: "Camera", exact: true }).count(),
        0,
        `${width}: camera source stays removed`,
      );
      assert.equal(
        await page.getByLabel("Camera native file choice", { exact: true }).count(),
        0,
        `${width}: no camera capture input`,
      );
      await shot(`file-source-chips-${width}-light`);
    }
    return { order: ["Upload files", "Cloud files"], squared: 72, widths: [320, 390, 1280] };
  });

  await run(
    "Default storage-unavailable case stays intact before synthetic recent files",
    async () => {
      await reset({ width: 1280, theme: "dark" });
      await addAttachments().click();
      await page.getByRole("dialog", { name: "Attachment sources" }).waitFor();
      await page.getByText("Cloud Storage is not set up on this deployment.").waitFor();
      assert.equal(await page.getByTitle(/^scorecard\.png ·/).count(), 0);
      assert.equal(
        await page.getByRole("button", { name: "Cloud files", exact: true }).isDisabled(),
        true,
      );
      const recentRequests = await page.evaluate(
        () => window.qaState.syntheticStorage?.recentRequests,
      );
      assert(recentRequests?.every((request) => !request.enabled));
      assert.deepEqual(
        recentRequests?.filter((request) => !request.everywhere),
        [{ enabled: false, withTree: false, everywhere: false }],
      );
      await shot("default-storage-unavailable-1280-dark");
      await enableSyntheticStorage();
      await page.getByTitle(/^scorecard\.png ·/).waitFor();
      await page.waitForFunction(
        () => window.qaState.syntheticStorage?.uploadSurface.at(-1) === true,
      );
      await shot("recent-files-1280-dark");
      const observation = await page.evaluate(() => ({
        queries: window.qaState.syntheticStorage?.recentRequests,
        surface: window.qaState.syntheticStorage?.uploadSurface,
        blockedRequests: window.qaState.blockedRequests,
      }));
      assert.equal(observation.surface?.at(-1), true);
      return observation;
    },
  );

  await run(
    "Recent multi-selection uses shared preparation and deduplicates a ready source",
    async () => {
      await reset({ width: 390, theme: "light" });
      await addAttachments().click();
      await enableSyntheticStorage();
      // The compact shared manager enters multi-selection through the file's
      // own menu; unselected compact tiles open rather than invent a checkbox.
      await page
        .getByRole("button", { name: "More actions for scorecard.png", exact: true })
        .click();
      for (const action of ["Rename", "Share", "Delete"]) {
        assert.equal(await page.getByRole("menuitem", { name: action, exact: true }).count(), 0);
      }
      await page.getByRole("menuitem", { name: "Select", exact: true }).click();
      await shot("recent-selection-mode-390-light");
      await page
        .getByRole("toolbar", { name: "Actions for the selected files" })
        .getByText("1 selected", { exact: true })
        .waitFor();
      await page.getByRole("checkbox", { name: "Select notes.pdf", exact: true }).click();
      await page
        .getByRole("toolbar", { name: "Actions for the selected files" })
        .getByText("2 selected", { exact: true })
        .waitFor();
      await shot("recent-selected-390-light");
      await page.getByRole("button", { name: "Add 2 selected files", exact: true }).click();
      await page.getByRole("dialog", { name: "Attachment sources" }).waitFor({ state: "detached" });
      await page.getByText("scorecard.png", { exact: true }).waitFor();
      await page.getByText("notes.pdf", { exact: true }).waitFor();
      // Canonical, within-limit recent images use their owned cloud IDs directly.
      assert.equal(
        await page.evaluate(() => window.qaState.syntheticStorage?.uploadStarts.length),
        0,
      );
      await addAttachments().click();
      await page.getByTitle(/^scorecard\.png ·/).waitFor();
      assert.equal(await page.getByText("Added to your next message", { exact: true }).count(), 1);
      await page
        .getByRole("button", { name: "More actions for scorecard.png", exact: true })
        .click();
      await page.getByRole("menuitem", { name: "Select", exact: true }).click();
      await page.getByRole("button", { name: "Add 1 selected files", exact: true }).click();
      await page.getByText("This file is already attached.", { exact: true }).waitFor();
      assert.equal(
        await page.evaluate(() => window.qaState.syntheticStorage?.uploadStarts.length),
        0,
      );
      await shot("recent-deduplicate-390-light");
      return { uploadStarts: 0, selectedBeforeAdd: 2, noOptimisticAddedText: true };
    },
  );

  await run("Recent image preparation failure is visible, removable, and retryable", async () => {
    await reset({ width: 390, theme: "dark" });
    await addAttachments().click();
    await enableSyntheticStorage();
    await page.evaluate(() => {
      window.qaState.syntheticStorage.failNextUpload = true;
    });
    await page
      .getByRole("button", { name: "More actions for retry-shot.bmp", exact: true })
      .click();
    await page.getByTitle(/^retry-shot\.bmp ·/).click();
    await page.getByText("Synthetic image preparation failure", { exact: true }).waitFor();
    await shot("recent-preparation-error-390-dark");
    await page.getByRole("button", { name: /Remove retry-shot\.bmp/ }).click();
    await page
      .getByRole("button", { name: /Remove retry-shot\.bmp/ })
      .waitFor({ state: "detached" });
    await addAttachments().click();
    await page
      .getByRole("button", { name: "More actions for retry-shot.bmp", exact: true })
      .click();
    await page.getByRole("menuitem", { name: "Open", exact: true }).click();
    await page.getByText("retry-shot.bmp", { exact: true }).waitFor();
    const raw = "Original synthetic text: {keep}; punctuation!";
    await text().fill(raw);
    await send().click();
    const evidence = await page.evaluate(() => ({
      uploads: window.qaState.syntheticStorage?.uploadStarts,
      sends: window.qaState.chatSends,
      blockedRequests: window.qaState.blockedRequests,
    }));
    assert.equal(evidence.uploads?.length, 2);
    assert.equal(evidence.sends[0]?.value, raw);
    assert.equal(evidence.sends[0]?.imageCount, 1);
    assert.deepEqual(evidence.blockedRequests, []);
    await shot("recent-preparation-retry-390-dark");
    return evidence;
  });

  await run("Recent query failure is not an empty library; real refresh recovers", async () => {
    await reset({ width: 320, theme: "light" });
    await addAttachments().click();
    await enableSyntheticStorage();
    await page.evaluate(() => window.qaState.syntheticStorage.setSyntheticRecent("error"));
    await page.getByText("Synthetic recent-file query failure", { exact: true }).waitFor();
    assert.equal(await page.getByTitle(/^scorecard\.png ·/).count(), 0);
    assert.equal(await page.getByText("Nothing stored yet", { exact: true }).count(), 0);
    assert.equal(
      await page.getByRole("button", { name: "Upload files", exact: true }).isEnabled(),
      true,
    );
    await shot("recent-query-error-320-light");
    await page.getByRole("button", { name: "Retry recent files", exact: true }).click();
    await page.getByTitle(/^scorecard\.png ·/).waitFor();
    assert.equal(
      await page.getByText("Synthetic recent-file query failure", { exact: true }).count(),
      0,
    );
    assert.equal(await page.evaluate(() => window.qaState.syntheticStorage?.queryRetries), 1);
    await shot("recent-query-recovered-320-light");
    return { retryCount: 1, nativeSourcesRemainEnabled: true, errorDistinctFromEmpty: true };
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
      await page.getByText("scorecard.png", { exact: true }).waitFor();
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
    await page.getByText("upload.png", { exact: true }).waitFor();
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
      await page.evaluate(() => window.qaState.syntheticStorage.setSyntheticRecent("error"));
      await page.getByRole("button", { name: "Retry recent files", exact: true }).waitFor();
      const errorState = (
        await assertVisibleCoarseControls('[role="dialog"][aria-label="Attachment sources"]')
      ).targets;
      assert(errorState.some((target) => target.name === "Retry recent files"));
      assertTargets([...errorState], `error + composer ${width}`);
      await shot(`coarse-error-${width}-${theme}`);
      await page.getByRole("button", { name: "Retry recent files", exact: true }).click();
      await page
        .getByRole("button", { name: "More actions for scorecard.png", exact: true })
        .waitFor();
      const recoveredState = (
        await assertVisibleCoarseControls('[role="dialog"][aria-label="Attachment sources"]')
      ).targets;
      assertTargets([...recoveredState], `retry + composer ${width}`);
      const measured = await assertVisibleCoarseControls(
        '[role="dialog"][aria-label="Attachment sources"]',
      );
      const selectedNames = measured.targets.map((target) => target.name);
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
      const sources = measured.targets;
      assert(sources.some((target) => /More actions for/.test(target.name)));
      assertTargets([...sources], `sources + composer ${width}`);
      await shot(`coarse-sources-${width}-${theme}`);
      await page
        .getByRole("button", { name: "More actions for scorecard.png", exact: true })
        .click();
      await page.getByRole("menuitem", { name: "Open", exact: true }).waitFor();
      const more = (await assertVisibleCoarseControls('[role="menu"][aria-label="File actions"]'))
        .targets;
      assert.equal(more.length, 2);
      assertTargets([...more], `More + composer ${width}`);
      await shot(`coarse-more-${width}-${theme}`);
      await page
        .getByRole("button", { name: "More actions for scorecard.png", exact: true })
        .click();
      await page
        .getByRole("menuitem", { name: "Open", exact: true })
        .waitFor({ state: "detached" });
      for (const name of ["scorecard.png", "retry-shot.bmp"]) {
        await page.getByRole("checkbox", { name: `Select ${name}`, exact: true }).click();
      }
      await page
        .getByRole("dialog")
        .getByRole("checkbox", { name: "Select all", exact: true })
        .waitFor();
      const selected = (
        await assertVisibleCoarseControls('[role="dialog"][aria-label="Attachment sources"]')
      ).targets;
      for (const name of ["Add 2 selected files", "Select all", "Clear"]) {
        assert(
          selected.some((target) => target.name === name),
          `Missing selected control: ${name}`,
        );
      }
      for (const name of ["scorecard.png", "retry-shot.bmp"]) {
        assert.equal(
          await page.getByRole("checkbox", { name: `Select ${name}`, exact: true }).isChecked(),
          true,
        );
        assert.match(
          await page.getByRole("checkbox", { name: `Select ${name}`, exact: true }).ariaSnapshot(),
          /\[checked\]/,
        );
      }
      assert.deepEqual(
        await page
          .getByRole("dialog")
          .getByRole("checkbox", { name: "Select all", exact: true })
          .evaluate((input) => ({
            checked: input.checked,
            indeterminate: input.indeterminate,
            ariaChecked: input.getAttribute("aria-checked"),
          })),
        { checked: false, indeterminate: true, ariaChecked: null },
      );
      assert.match(
        await page
          .getByRole("dialog")
          .getByRole("checkbox", { name: "Select all", exact: true })
          .ariaSnapshot(),
        /checked=mixed/,
      );
      assertTargets([...selected], `selection + composer ${width}`);
      await shot(`coarse-selected-${width}-${theme}`);
      await page.getByRole("dialog").getByRole("button", { name: "Clear", exact: true }).click();
      const cleared = (
        await assertVisibleCoarseControls('[role="dialog"][aria-label="Attachment sources"]')
      ).targets;
      assertTargets([...cleared], `cleared + composer ${width}`);
      assert.equal(
        await page.getByRole("checkbox", { name: "Select all", exact: true }).count(),
        0,
      );
      await page.getByRole("checkbox", { name: "Select scorecard.png", exact: true }).click();
      await page
        .getByRole("dialog")
        .getByRole("checkbox", { name: "Select all", exact: true })
        .click();
      for (const name of ["scorecard.png", "retry-shot.bmp", "notes.pdf"]) {
        assert.equal(
          await page.getByRole("checkbox", { name: `Select ${name}`, exact: true }).isChecked(),
          true,
        );
      }
      assert.equal(
        await page
          .getByRole("dialog")
          .getByRole("checkbox", { name: "Select all", exact: true })
          .isChecked(),
        true,
      );
      const selectAll = (
        await assertVisibleCoarseControls('[role="dialog"][aria-label="Attachment sources"]')
      ).targets;
      assert(selectAll.some((target) => target.name === "Add 3 selected files"));
      assert.equal(
        selectAll.filter((target) => /^Open (retry-shot|notes|scorecard)/.test(target.name)).length,
        3,
      );
      assertTargets([...selectAll], `select all + composer ${width}`);
      await shot(`coarse-select-all-${width}-${theme}`);
      await page.getByRole("dialog").getByRole("button", { name: "Clear", exact: true }).click();
      const clearedAgain = (
        await assertVisibleCoarseControls('[role="dialog"][aria-label="Attachment sources"]')
      ).targets;
      assert.equal(await page.locator("form").count(), 1);
      const controls = await assertVisibleCoarseControls("form");
      assertTargets(controls.targets, `cleared again + composer ${width}`);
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
        sources,
        more,
        selected,
        cleared,
        selectAll,
        clearedAgain,
        errorState,
        recoveredState,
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
      "Real controlled AskView, DateRangePicker and Todo/Mock run host seams; synthetic provider, cloud-query/upload surfaces and picker callback only; no owner-scoped or live-storage verification",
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
