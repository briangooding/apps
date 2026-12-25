var t = "light"; try { t = localStorage.getItem("ooj-theme") || "light"; } catch (e) {}
document.documentElement.dataset.theme = t;
