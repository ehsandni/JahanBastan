module.exports = ({ desktopMinWidth = 640 } = {}) => ({
  postcssPlugin: "mobile-hover",
  OnceExit(root, { AtRule }) {
    const rules = [];
    const hover = /(?<!\\):hover\b/;
    root.walkRules(rule => {
      if (hover.test(rule.selector)) rules.push(rule);
    });
    for (const rule of rules) {
      // Keep focus and other alternatives in mixed selectors working on phones.
      const mobile = new AtRule({ name: "media", params: `(width < ${desktopMinWidth}px)` });
      mobile.append(rule.clone({ selector: rule.selector.replace(/(?<!\\):hover\b/g, ":not(*)") }));
      const desktop = new AtRule({ name: "media", params: `(min-width: ${desktopMinWidth}px)` });
      rule.replaceWith(mobile, desktop);
      desktop.append(rule);
    }
  },
});

// Next.js/PostCSS must call this factory, rather than treating it as a legacy
// transformer (whose return value is ignored).
module.exports.postcss = true;
