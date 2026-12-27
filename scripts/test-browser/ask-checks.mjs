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
    await page.waitForFunction(
      () =>
        document.querySelector("[data-qa-harness]")?.getAttribute("data-qa-generation") ===
        String(window.qaState.generationTarget),
    );
    await page.waitForFunction(
      (dark) => document.documentElement.classList.contains("dark") === dark,
      theme === "dark",
    );
  }
  async function arm(label, expectReady = true) {
    await page.getByRole("button", { name: "Open tools", exact: true }).click();
    await page.getByRole("menuitem", { name: new RegExp(`^${label}`) }).click();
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
    try {
      const detail = await check();
      results.push({ name, pass: true, detail });
      console.log(`PASS ${name}`, JSON.stringify(detail));
    } catch (error) {
      const failureDiagnostics = await page
        .evaluate(() => ({
          draft: document.querySelector("textarea")?.value,
          activeElement: document.activeElement?.outerHTML,
          qaState: window.qaState,
        }))
        .catch(() => null);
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
          const px = (value) =>
            value === "auto" || value === "none" ? 0 : Number.parseFloat(value);
          const style = getComputedStyle(element);
          const owner = element.closest("[data-composer-scope-capsule]") ?? element.parentElement;
          const parent = owner.getBoundingClientRect();
          const parentStyle = getComputedStyle(owner);
          // These targets use uniform after:inset / coarse:-inset-2. An auto
          // pseudo width is its available inline size, not its painted hit width.
          if (
            after.top !== after.right ||
            after.top !== after.bottom ||
            after.top !== after.left ||
            after.transform !== "none"
          ) {
            throw new Error(`Unsupported non-uniform hit area: ${after.cssText}`);
          }
          const inset = px(after.top);
          const hit = {
            left: rect.left + inset,
            right: rect.right - inset,
            top: rect.top + inset,
            bottom: rect.bottom - inset,
          };
          return [
            {
              name: (element.getAttribute("aria-label") || "").startsWith("Change task schedule,")
                ? "Schedule tasks"
                : element.getAttribute("aria-label") || element.textContent?.trim() || "unnamed",
              accessibleName: element.getAttribute("aria-label"),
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
      // Preserve minimum 44px, the 8px inset, and the actual illustrated geometry.
      assert.equal(
        target.hit.width,
        target.visual.width + 16,
        `${target.name}: ${JSON.stringify(target)}`,
      );
      assert.ok(target.hit.width >= 44, `${target.name}: ${JSON.stringify(target)}`);
      assert.equal(
        target.hit.height,
        target.visual.height + 16,
        `${target.name}: ${JSON.stringify(target)}`,
      );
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
        screen: { view: "ask", date: new Intl.DateTimeFormat("en-CA").format(new Date()) },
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
    await page.getByRole("button", { name: "Remove Add Mock", exact: true }).click();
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
      await page.getByRole("button", { name: "Remove Plan Todo", exact: true }).click();
      assert.equal(await text().inputValue(), preserved);
      await arm("Add Mock");
      assert.equal(await text().inputValue(), preserved);
      await page.getByRole("button", { name: "Remove Add Mock", exact: true }).click();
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
      await page.getByRole("button", { name: "Remove Plan Todo", exact: true }).click();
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
      await page.getByRole("button", { name: "Remove Plan Todo", exact: true }).click();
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
  await cdp.detach();
  const report = {
    baseRevision: revision,
    sourceDiffHash,
    surface:
      "Real controlled AskView, DateRangePicker and Todo/Mock run host seams; synthetic provider and tool transport only",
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
      "cloud/blob uploads",
      "physical touch, hardware IME, screen readers, Firefox and WebKit",
    ],
    limitations:
      "System Chromium with synthetic inputs; not a live service or real-device certification.",
  };
  await writeFile(path.join(artifactRoot, "browser-report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (results.some((result) => !result.pass)) process.exitCode = 1;
}
