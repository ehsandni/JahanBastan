module.exports = () => ({
  postcssPlugin: "mobile-hover",
  OnceExit(root, { AtRule }) {
    const rules = [];
    const hover = /(?<!\\):hover\b/;
    root.walkRules(rule => {
      if (hover.test(rule.selector)) rules.push(rule);
    });
    for (const rule of rules) {
      // Keep focus and other alternatives in mixed selectors working on phones.
      const mobile = new AtRule({ name: "media", params: "(width < 640px)" });
      mobile.append(rule.clone({ selector: rule.selector.replace(/(?<!\\):hover\b/g, ":not(*)") }));
      const desktop = new AtRule({ name: "media", params: "(min-width: 640px)" });
      rule.replaceWith(mobile, desktop);
      desktop.append(rule);
    }
  },
});
