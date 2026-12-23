// Runs before first paint so the saved theme does not flash.
try {
  const theme = JSON.parse(localStorage.getItem("nt.theme"));
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
} catch {
  // Storage is blocked: the system theme applies.
}
