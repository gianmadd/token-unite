// Minimal local runtime for the .dc.html mockups: {{expr}}, <sc-for>, <sc-if>, <helmet>, DCLogic state.
class DCLogic { constructor() { this.state = {}; } setState(p) { Object.assign(this.state, p); render(); } renderVals() { return {}; } }
let tpl, comp, root;
const evalExpr = (expr, scope) => new Function('scope', `with (scope) { return (${expr}); }`)(scope);
const interp = (s, scope) => s.replace(/\{\{([^}]*)\}\}/g, (_, e) => { const v = evalExpr(e, scope); return v == null ? '' : v; });
const expr = (node, name) => (node.getAttribute(name) || '').replace(/^\s*\{\{|\}\}\s*$/g, '');
const kids = (node, scope) => [...node.childNodes].flatMap((c) => build(c, scope));
function build(node, scope) {
  if (node.nodeType === 3) return [document.createTextNode(interp(node.textContent, scope))];
  if (node.nodeType !== 1) return [];
  const tag = node.localName;
  if (tag === 'sc-for') { const as = node.getAttribute('as'); return (evalExpr(expr(node, 'list'), scope) || []).flatMap((item) => kids(node, { ...scope, [as]: item })); }
  if (tag === 'sc-if') return evalExpr(expr(node, 'value'), scope) ? kids(node, scope) : [];
  const el = node.cloneNode(false);
  for (const { name, value } of [...node.attributes]) {
    if (name.startsWith('hint-')) el.removeAttribute(name);
    else if (value.includes('{{')) {
      if (name.startsWith('on')) { el.removeAttribute(name); el.addEventListener(name.slice(2), evalExpr(expr(node, name), scope)); }
      else el.setAttribute(name, interp(value, scope));
    }
  }
  el.append(...kids(node, scope));
  return [el];
}
function render() {
  const t = document.createElement('template'); t.innerHTML = tpl;
  root.replaceChildren(...kids(t.content, comp ? comp.renderVals() : {}));
}
document.addEventListener('DOMContentLoaded', () => {
  root = document.querySelector('x-dc');
  const helmet = root.querySelector('helmet');
  if (helmet) { document.head.append(...helmet.childNodes); helmet.remove(); }
  tpl = root.innerHTML;
  const script = document.querySelector('script[type="text/x-dc"]');
  if (script) comp = new (new Function('DCLogic', `${script.textContent}; return Component;`)(DCLogic))();
  render();
});
