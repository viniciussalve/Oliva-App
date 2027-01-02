import { launchChromium, selectNote } from "./chromium.mjs";
import assert from "node:assert/strict";
import { checkVisibleIcons } from "./icons.mjs";
const b = await launchChromium();
try {
  for (const [width, height, name, phone] of [
    [1440, 900, "desk", false],
    [390, 844, "phone", true],
    [320, 620, "small", true],
    [1024, 730, "medium", false],
    [880, 720, "narrow", false],
  ]) {
    const p = await b.newPage({
      viewport: { width, height },
      isMobile: phone,
      hasTouch: phone,
      deviceScaleFactor: 1,
    });
    p.on("pageerror", (e) => console.log("error", e));
    p.on("console", (m) => {
      if (m.type() === "error" || m.type() === "warning")
        console.log(m.text().slice(0, 350));
    });
    await p.goto(new URL("../dist/index.html", import.meta.url).href);
    await p.waitForSelector(".node-name", { timeout: 4000 });
    await p.evaluate(() => document.fonts.ready);
    await checkVisibleIcons(p);
    async function checkCorners(expected) {
      const measured = await p.evaluate(
        (expected) =>
          Object.fromEntries(
            Object.keys(expected).map((selector) => [
              selector,
              getComputedStyle(document.querySelector(selector))
                .borderTopLeftRadius,
            ]),
          ),
        expected,
      );
      for (const [selector, radius] of Object.entries(expected))
        if (measured[selector] !== radius + "px")
          throw Error(selector + " fora do padrão: " + measured[selector]);
    }
    await checkCorners({
      ".card": 15,
      ".entry": 6,
      ...(phone
        ? { ".dock-add": 999 }
        : {
            ".search": 11,
            ".search kbd": 0,
            ".workspace-name": 6,
          }),
    });
    const detailRadii = {
      ".detail": 0,
      ".type-trigger": 6,
      ".ol-toolbar": 12,
      ".ol-toolbar .ol-action": 6,
      ".ol-structure .ol-row": 10,
      ".rich input[type=checkbox]": phone ? 6 : 4,
    };
    const openPanel = async () => {
      await p
        .getByRole("button", { name: "Design", exact: true })
        .click({ clickCount: phone ? 1 : 2 });
      await p
        .locator(".detail")
        .evaluate((el) =>
          Promise.all(el.getAnimations().map((a) => a.finished)),
        );
    };
    if (!phone) {
      await openPanel();
      await selectNote(p);
      await checkCorners(detailRadii);
      await checkVisibleIcons(p);
    }
    const widths = await p
      .locator(".card")
      .evaluateAll((cards) =>
        cards.map((card) => card.getBoundingClientRect().width),
      );
    console.log(name, "larguras", widths);
    if (widths.some((w) => w !== (phone ? width - (width <= 365 ? 16 : 24) : 280)))
      throw Error("Largura inesperada da coluna");
    const steps = await p
      .locator(".card")
      .first()
      .locator(".entry")
      .evaluateAll((rows) =>
        rows
          .slice(1)
          .map(
            (row, i) =>
              row.getBoundingClientRect().top -
              rows[i].getBoundingClientRect().top,
          ),
      );
    console.log(name, [...new Set(steps)]);
    if (steps.some((step) => step !== (phone ? 52 : 34)))
      throw Error("Espaçamento inesperado");
    if (!phone) {
      const layout = await p.evaluate(() => {
        const rect = (s) => document.querySelector(s).getBoundingClientRect();
        const after = (prev, next) => rect(next).top - rect(prev).bottom;
        return {
          edge: rect(".card").left,
          columnGap: rect(".card + .card").left - rect(".card").right,
          topGap: after(".actions", ".card"),
          headerHeight: rect(".card > header").height,
          columnTitle: getComputedStyle(
            document.querySelector(".card > header h2"),
          ).fontSize,
          inset: rect(".tree").left - rect(".card").left,
          headerGap: after(".card > header", ".tree"),
          row: rect(".entry").height,
          avatar: rect(".entry .avatar").width,
          symbol: rect(".entry .symbol").width,
          rowGap: getComputedStyle(document.querySelector(".tree")).rowGap,
          gutter: rect(".who").left - rect(".detail").left,
          header: rect(".path").height,
          tabs: rect(".item-tabs").height,
          content: after(".item-tabs", ".who"),
          typeGap: rect(".who h1").left - rect(".type-trigger").right,
          noteGap: after(".who", ".note"),
          toolbarHeight: rect(".ol-toolbar").height,
          editorGap: after(".ol-toolbar", ".rich"),
          titleGap: after(".rich p", ".rich h3"),
          taskGap: after(".rich li", ".rich li+li"),
          structure: after(".note", ".structure"),
          list: after(".map-frame", ".ol-list"),
          countGap: rect(".card .count").left - rect(".card h2").right,
          newColumnAction: !!document.querySelector(
            ".topbar .actions :is(.primary,i)",
          ),
          subrow: rect(".ol-list .ol-row").height,
          panelWidthMatches: Math.abs(rect(".detail").width - Math.min(480, innerWidth * 0.46)) <= 1 / 64,
          search: rect(".actions .search").width,
          toolsFit:
            document.querySelector(".ol-toolbar").scrollWidth <=
            rect(".ol-toolbar").width + 1,
        };
      });
      assert.deepEqual(layout, {
        edge: 32,
        columnGap: 13,
        topGap: 40,
        headerHeight: 30,
        columnTitle: "15px",
        inset: 7,
        headerGap: 4,
        row: 32,
        avatar: 22,
        symbol: 20,
        rowGap: "2px",
        gutter: 26,
        header: 54,
        tabs: 29,
        content: 16,
        typeGap: 0,
        noteGap: 20,
        toolbarHeight: 30,
        editorGap: 8,
        titleGap: 28,
        taskGap: 12,
        structure: 28,
        list: 0,
        subrow: 46,
        panelWidthMatches: true,
        countGap: 10,
        newColumnAction: false,
        search: 280,
        toolsFit: true,
      });
      const offsets = await p
        .locator(".tree")
        .first()
        .evaluate((tree) => {
          const x = tree.getBoundingClientRect().left;
          return Array.from(
            tree.querySelectorAll(".node-name > span:last-child"),
          )
            .slice(0, 4)
            .map((n) => n.getBoundingClientRect().left - x);
        });
      console.log("Recuos:", offsets);
      if (offsets.join() !== "58,82,82,82")
        throw Error("Recuos inesperados com ícones de 20 px");
    }
    await p.screenshot({ path: "dist/test-artifacts/" + name + ".png", animations: "disabled" });
    if (!phone) await p.getByRole("button", { name: "Fechar painel" }).click();
    if (name === "desk" || name === "phone" || name === "small") {
      await p.locator(".workspace-name").click();
      await p.getByRole("button", { name: "Criar tipo", exact: true }).click();
      await p.getByLabel("Nome", { exact: true }).fill("Missão");
      await p.getByRole("button", { name: "Heroicons (316)" }).click();
      await checkVisibleIcons(p);
      await p.screenshot({
        path: "dist/test-artifacts/" + name + "-icons.png",
        animations: "disabled",
      });
      await p.getByRole("button", { name: "Fechar janela" }).click();
    }
    if (!phone) {
      for (const panelOpen of [false, true]) {
        if (panelOpen) await openPanel();
        const separation = await p
          .locator(".actions .search")
          .evaluate((search) => {
            const undo = search.nextElementSibling.getBoundingClientRect();
            return undo.left - search.getBoundingClientRect().right;
          });
        if (separation < 0 || separation > 7) throw Error("Busca desalinhada");
        if (panelOpen) await p.keyboard.press("Control+k");
        else
          await p.getByRole("button", { name: /^Buscar(?: Ctrl K)?$/ }).click();
        await p.locator("dialog").waitFor();
        await p.keyboard.press("Escape");
        await p.locator("dialog").waitFor({ state: "detached" });
        const info = await p.locator(".board").evaluate((board) => {
          const cards = [...board.querySelectorAll(".card")];
          const panel = document.querySelector(".detail");
          const before = panel?.getBoundingClientRect().left;
          board.scrollLeft = board.scrollWidth;
          return {
            fixed: cards.every(
              (card) => card.getBoundingClientRect().width === 280,
            ),
            scroll: board.scrollLeft,
            visible:
              cards.at(-1).getBoundingClientRect().right <=
              board.getBoundingClientRect().right,
            stable:
              before === panel?.getBoundingClientRect().left &&
              document.body.scrollWidth <= innerWidth,
          };
        });
        console.log(name, panelOpen ? "aberto" : "fechado", info);
        if (
          !info.fixed ||
          !info.visible ||
          !info.stable ||
          (width === 880 && !info.scroll)
        )
          throw Error("Falha na rolagem das colunas");
      }
    }
    if (phone) {
      await p.getByRole("button", { name: "Design", exact: true }).tap();
      await p.waitForSelector(".ProseMirror", { timeout: 4000 });
      await selectNote(p);
      await checkCorners(detailRadii);
      await p.screenshot({
        path: "dist/test-artifacts/" + name + "-editor.png",
        animations: "disabled",
      });
      await p.getByRole("button", { name: "Novo", exact: true }).tap();
      assert.equal(await p.locator("dialog[open]").count(), 0);
      assert.equal(await p.locator(".who textarea").inputValue(), "");
      await p.screenshot({
        path: "dist/test-artifacts/" + name + "-add.png",
        animations: "disabled",
      });
    }
    await p.close();
  }
} finally {
  await b.close();
}
