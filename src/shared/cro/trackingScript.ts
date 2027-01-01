import { CRO_EVENTS, CRO_PARAM } from "./sections";

export const MEASUREMENT_ID = /^G-[A-Z0-9]{4,20}$/;

/**
 * The script a site owner pastes into every page. Analytics and Clarity's
 * export don't say which section people stop at, what they press or which
 * form field loses them, so this sends just that to the site's own Analytics.
 *
 * It runs on other people's sites, so: no cookies, no network calls of its
 * own, never what somebody types, emails and long numbers stripped from
 * labels, and a hard cap on events per page. It goes through the site's gtag,
 * so Consent Mode applies to it like to any other event.
 */
export function trackingScript(measurementId: string): string {
  if (!MEASUREMENT_ID.test(measurementId))
    throw new Error("Not an Analytics measurement ID.");
  return `<script>
(function () {
  if (window.__cro || !("IntersectionObserver" in window)) return;
  window.__cro = 1;
  window.dataLayer = window.dataLayer || [];
  var gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  var left = 60;
  function send(name, item, value) {
    if (!item || left-- <= 0) return;
    gtag("event", name, { ${CRO_PARAM}: item, value: value || 0, send_to: "${measurementId}" });
  }
  function clean(text) {
    return (text || "").replace(/\\S+@\\S+/g, "").replace(/\\d{5,}/g, "").replace(/\\s+/g, " ").trim().slice(0, 60);
  }
  function start() {
    var seen = [], seconds = {}, current = null, since = 0, clicked = {}, field = null, sent = false, done = false;
    var marks = document.querySelectorAll("[data-cro]");
    if (!marks.length) marks = document.querySelectorAll("h1, h2");
    marks = Array.prototype.filter.call(marks, function (el) {
      return !el.closest("header, footer, nav, dialog, [aria-hidden=true]");
    }).slice(0, 25);
    function enter(name) {
      var now = Date.now();
      if (current && !document.hidden) seconds[current] = (seconds[current] || 0) + Math.min((now - since) / 1000, 120);
      current = name || current;
      since = now;
    }
    var watch = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var i = marks.indexOf(entry.target);
        var label = clean(entry.target.getAttribute("data-cro") || entry.target.textContent);
        var name = (i < 9 ? "0" : "") + (i + 1) + " " + (label || "Untitled");
        enter(name);
        if (seen.indexOf(name) < 0) { seen.push(name); send("${CRO_EVENTS.section}", name); }
      });
    }, { rootMargin: "0px 0px -25% 0px" });
    marks.forEach(function (el) { watch.observe(el); });
    document.addEventListener("click", function (e) {
      var el = e.target.closest && e.target.closest("a, button, [role=button], input[type=submit]");
      if (!el) return;
      var label = clean(el.getAttribute("data-cro") || el.getAttribute("aria-label") || el.textContent || (el.type === "submit" ? el.value : "")) || "No label";
      if (clicked[label]) return;
      clicked[label] = 1;
      send("${CRO_EVENTS.click}", label);
    }, true);
    document.addEventListener("focusin", function (e) {
      var el = e.target;
      if (!el.form || !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) || /^(search|hidden|submit|button|password)$/.test(el.type)) return;
      field = clean((el.labels && el.labels[0] && el.labels[0].textContent) || el.getAttribute("aria-label") || el.placeholder || el.name || el.id) || "No label";
    });
    document.addEventListener("submit", function () { sent = true; }, true);
    function finish() {
      if (done) return;
      done = true;
      enter();
      send("${CRO_EVENTS.leave}", current);
      Object.keys(seconds).sort(function (a, b) { return seconds[b] - seconds[a]; }).slice(0, 5)
        .forEach(function (name) { send("${CRO_EVENTS.time}", name, Math.round(seconds[name])); });
      if (field && !sent) send("${CRO_EVENTS.field}", field);
    }
    window.addEventListener("pagehide", finish);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
</script>`;
}
