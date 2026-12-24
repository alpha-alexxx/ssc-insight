import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";

// The live route owns identity/history. The Ask provider must remain available;
// it consumes listing, not ask generation. No prompt, model, or account write is sent.
const base = process.env.ASK_REVIEW_URL || "http://127.0.0.1:3100";
const status = await fetch(`${base}/api/ai/status`, { redirect: "manual" });
if (!status.ok) {
  throw new Error(
    `Ask review needs the local development identity (HTTP ${status.status}). Start only the local preview with DEV_AUTH_BYPASS=true.`,
  );
}
const browser = await chromium.launch({ headless: true });
const results = [];
const errors = [];
try {
  for (const width of [320, 390, 768, 1440]) {
    const height = width < 600 ? 640 : 900;
    const phone = width < 600;
    const usesDrawer = width < 1024;
    const context = await browser.newContext({
      viewport: { width, height },
      isMobile: phone,
      hasTouch: phone,
    });
    await context.addInitScript(() => {
      const messages = Array.from({ length: 30 }, (_, i) => ({
        id: `synthetic-${i}`,
        role: i % 2 ? "assistant" : "user",
        content:
          i % 2
            ? `Synthetic revision step ${i + 1}. Review the error pattern, explain the rule, then apply one focused practice drill. This intentionally long answer exercises the transcript scrollport.`
            : `Synthetic practice question ${i + 1}: how should I revise this pattern?`,
      }));
      localStorage.setItem(
        "ssc.ai.conversations.v1",
        JSON.stringify([
          {
            id: "synthetic-integrated-route",
            title: "Synthetic scroll verification",
            createdAt: "2026-01-01T10:00:00.000Z",
            updatedAt: "2026-01-01T10:00:00.000Z",
            messages,
          },
        ]),
      );
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${base}/ask`, { waitUntil: "domcontentloaded" });
    if (!new URL(page.url()).pathname.endsWith("/ask")) {
      throw new Error(`Ask route was not rendered: ${page.url()}`);
    }
    // Device storage and background workspace requests need not become idle
    // before the actual Ask field is hydrated and ready for interaction.
    await page.getByRole("textbox", { name: "Message", exact: true }).waitFor();
    // The field hydrates before the local-history provider restores a chat.
    // Wait for the actual restored transcript, not an early empty-shell button.
    await page
      .locator(".ask-conversation-scroll article[aria-label='Coach reply']")
      .last()
      .waitFor();
    if (usesDrawer) {
      await page.getByRole("button", { name: "Open chat sidebar", exact: true }).click();
    }
    const chatHistory = usesDrawer
      ? page.getByRole("dialog", { name: "Navigation", exact: true })
      : page.locator("aside:visible").first();
    await chatHistory.waitFor({ state: "visible" });
    const savedChat = chatHistory
      .locator("button[data-chat]")
      .filter({ hasText: "Synthetic scroll verification" });
    await savedChat.waitFor({ state: "visible" });
    await page.screenshot({
      path: `output/ask-tool-tray-verification/ask-real-history-${width}.png`,
    });
    const historyRows = await savedChat.count();
    if (historyRows !== 1) throw new Error(`Expected one synthetic chat, found ${historyRows}`);
    console.log(
      JSON.stringify({
        width,
        historyRows,
        storedFixture: await page.evaluate(
          () => localStorage.getItem("ssc.ai.conversations.v1") !== null,
        ),
      }),
    );
    await savedChat.click();
    if (usesDrawer) await chatHistory.waitFor({ state: "detached" });
    // ChatScroll's class is on its wrapper. Its overflow-y-auto child is the real viewport.
    const scroller = page.locator(".ask-conversation-scroll > div[aria-label='Conversation']");
    await scroller.waitFor();
    await page
      .locator(".ask-conversation-scroll article[aria-label='Coach reply']")
      .last()
      .waitFor();
    // Initial loading can finish near (not exactly at) the bottom while local
    // history and answer layout settle. Put the human at an explicit starting
    // point before checking gesture direction and the existing follow control.
    await scroller.press("End");
    await page.waitForFunction(() => {
      const el = document.querySelector(
        ".ask-conversation-scroll > div[aria-label='Conversation']",
      );
      return el && el.scrollHeight - el.clientHeight - el.scrollTop < 2;
    });
    const geometry = await page.evaluate(() => {
      const form = document.querySelector("main form").getBoundingClientRect();
      const main = document.querySelector("main");
      return {
        viewport: innerHeight,
        main: main.getBoundingClientRect().height,
        child: document.querySelector("main > .workspace-content").getBoundingClientRect().height,
        document: document.documentElement.scrollHeight,
        horizontal: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        composer: { top: form.top, bottom: form.bottom },
        scrollers: document.querySelectorAll(
          ".ask-conversation-scroll > div[aria-label='Conversation']",
        ).length,
      };
    });
    if (
      geometry.main > height + 1 ||
      geometry.child > geometry.main + 1 ||
      geometry.document > height + 1 ||
      geometry.horizontal > 1 ||
      geometry.composer.bottom > height + 1 ||
      geometry.composer.top < 0 ||
      geometry.scrollers !== 1
    ) {
      throw new Error(
        `Integrated route bounds failed: ${JSON.stringify({ width, height, geometry })}`,
      );
    }

    await scroller.hover();
    await page.mouse.wheel(0, -3000);
    const jump = page.getByRole("button", { name: "Jump to latest", exact: true });
    await jump.waitFor({ state: "visible" });
    await page.waitForFunction(
      () => !document.querySelector("button[aria-label='Jump to latest']").inert,
    );
    await jump.click();
    await page.waitForFunction(() => {
      const el = document.querySelector(
        ".ask-conversation-scroll > div[aria-label='Conversation']",
      );
      return el.scrollHeight - el.clientHeight - el.scrollTop < 2;
    });

    await scroller.focus();
    await page.keyboard.press("Home");
    await page.waitForFunction(
      () =>
        document.querySelector(".ask-conversation-scroll > div[aria-label='Conversation']")
          .scrollTop === 0,
    );
    await page.keyboard.press("End");
    await page.waitForFunction(() => {
      const el = document.querySelector(
        ".ask-conversation-scroll > div[aria-label='Conversation']",
      );
      return el.scrollHeight - el.clientHeight - el.scrollTop < 2;
    });

    let touch = false;
    if (phone) {
      const box = await scroller.boundingBox();
      const x = Math.round(box.x + box.width / 2);
      const y = Math.round(Math.min(box.y + box.height - 70, height - 250));
      const session = await context.newCDPSession(page);
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x, y }],
      });
      for (let offset = 20; offset <= 120; offset += 20) {
        await session.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [{ x, y: y + offset }],
        });
        await page.waitForTimeout(16);
      }
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await page.waitForFunction(() => {
        const el = document.querySelector(
          ".ask-conversation-scroll > div[aria-label='Conversation']",
        );
        return el.scrollHeight - el.clientHeight - el.scrollTop > 20;
      });
      touch = true;
      await jump.click();
      await page.waitForFunction(() => {
        const el = document.querySelector(
          ".ask-conversation-scroll > div[aria-label='Conversation']",
        );
        return el.scrollHeight - el.clientHeight - el.scrollTop < 2;
      });
    }
    await page.waitForFunction(() => {
      const el = document.querySelector(
        ".ask-conversation-scroll > div[aria-label='Conversation']",
      );
      const articles = el?.querySelectorAll("article");
      const last = articles?.[articles.length - 1];
      if (!el || !last) return false;
      const viewport = el.getBoundingClientRect();
      const reply = last.getBoundingClientRect();
      // A long reply may extend above the viewport, but its ending must be visible.
      return reply.bottom >= viewport.top && reply.bottom <= viewport.bottom + 1;
    });
    await page.waitForFunction(() => {
      const button = document.querySelector("button[aria-label='Jump to latest']");
      return button?.inert && Number(getComputedStyle(button).opacity) === 0;
    });
    await page.screenshot({
      path: `output/ask-tool-tray-verification/ask-real-conversation-${width}.png`,
    });
    if (width === 390) {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.waitForFunction(
        () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      );
      await scroller.focus();
      await page.keyboard.press("Home");
      // Headless Chromium lets its native Home animation override a subsequent
      // instant scroll (also in a page without Ask). Finish the requested key
      // motion before exercising Jump rather than weakening the bottom check.
      await page.waitForFunction(
        () =>
          document.querySelector(".ask-conversation-scroll > div[aria-label='Conversation']")
            .scrollTop === 0,
      );
      await jump.waitFor({ state: "visible" });
      await page.waitForFunction(
        () => !document.querySelector("button[aria-label='Jump to latest']").inert,
      );
      await jump.click();
      await page
        .waitForFunction(
          () => {
            const el = document.querySelector(
              ".ask-conversation-scroll > div[aria-label='Conversation']",
            );
            return el.scrollHeight - el.clientHeight - el.scrollTop < 2;
          },
          undefined,
          { timeout: 5000 },
        )
        .catch(async (error) => {
          console.error(
            "Reduced-motion Jump diagnostics",
            JSON.stringify(
              await page.evaluate(() => {
                const el = document.querySelector(
                  ".ask-conversation-scroll > div[aria-label='Conversation']",
                );
                return {
                  reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
                  scroll: el
                    ? {
                        top: el.scrollTop,
                        height: el.clientHeight,
                        content: el.scrollHeight,
                        behavior: getComputedStyle(el).scrollBehavior,
                      }
                    : null,
                };
              }),
            ),
          );
          await page.screenshot({
            path: "output/ask-tool-tray-verification/reduced-motion-failure.png",
          });
          throw error;
        });
      // Ask deliberately hides AppHeader. Its exposed theme control lives in
      // the same workspace sidebar as the verified conversation selector.
      await page.getByRole("button", { name: "Open chat sidebar", exact: true }).click();
      const navigation = page.getByRole("dialog", { name: "Navigation", exact: true });
      await navigation.getByRole("button", { name: "Switch to dark theme", exact: true }).click();
      await navigation.getByRole("button", { name: "Close", exact: true }).click();
      await navigation.waitFor({ state: "detached" });
      await page.waitForFunction(() => document.documentElement.classList.contains("dark"));
      await page.screenshot({
        path: "output/ask-tool-tray-verification/ask-real-conversation-phone-dark.png",
      });
    }
    results.push({ width, height, ...geometry, wheelJump: true, keyboard: true, touch });
    await context.close();
  }
  if (errors.length) throw new Error(`Real route browser errors: ${errors.join("\n")}`);
  await mkdir("output/ask-tool-tray-verification", { recursive: true });
  await writeFile(
    "output/ask-tool-tray-verification/real-route-results.json",
    JSON.stringify(results, null, 2),
  );
  console.log(JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
