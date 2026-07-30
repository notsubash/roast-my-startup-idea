/**
 * Self-check for dialog portal dismiss exemption (Map competitors + Type select).
 * Mirrors web/src/ui/dialog.tsx isPortaledOverlayTarget selector list.
 */
const PORTAL_SELECTOR = [
  "[data-radix-select-content]",
  "[data-radix-popper-content-wrapper]",
  "[data-radix-menu-content]",
  "[data-radix-dropdown-menu-content]",
  "[role='listbox']",
  "[role='menu']",
].join(",");

function matchesPortalSelector(attrs) {
  const role = attrs.role;
  if (role === "listbox" && PORTAL_SELECTOR.includes("[role='listbox']")) return true;
  if (role === "menu" && PORTAL_SELECTOR.includes("[role='menu']")) return true;
  if (
    "data-radix-select-content" in attrs &&
    PORTAL_SELECTOR.includes("[data-radix-select-content]")
  ) {
    return true;
  }
  if (
    "data-radix-popper-content-wrapper" in attrs &&
    PORTAL_SELECTOR.includes("[data-radix-popper-content-wrapper]")
  ) {
    return true;
  }
  return false;
}

const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

assert(matchesPortalSelector({ role: "listbox" }), "listbox exempt");
assert(matchesPortalSelector({ role: "menu" }), "menu exempt");
assert(matchesPortalSelector({ "data-radix-select-content": "" }), "select content exempt");
assert(!matchesPortalSelector({}), "plain element not exempt");
assert(PORTAL_SELECTOR.includes("[role='listbox']"), "selector list includes listbox");

console.log("dialog-portal-exempt: ok");
