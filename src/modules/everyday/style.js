export function style() {
  const sheet = document.createElement("style");
  sheet.textContent = `
#cpr-everyday{--ed:#61f3dc;--line:#283c48;z-index:101;position:fixed;left:48%;top:48%;transform:translate(-50%,-50%);width:min(875px,96vw);height:min(722px,93vh);background:#091119;color:#e9f2f7;box-shadow:0 12px 64px #000b;border:1px solid #405463;border-top:3px solid #fe334c;font:15px/1.35 Jost,Arial,sans-serif;display:flex;flex-direction:column;outline:0;pointer-events:all;color-scheme:dark;isolation:isolate}
#cpr-everyday *{box-sizing:border-box;min-width:0}
#cpr-everyday :is(header,.ed-bar,.ed-row,.ed-meta,header div){display:flex;align-items:center;gap:9px;flex-wrap:wrap}
#cpr-everyday header{background:#121f29;padding:11px 16px;justify-content:space-between;font:700 16px Tektur,Arial;cursor:move;user-select:none;letter-spacing:1px}
#cpr-everyday header span{color:#ff435a}
#cpr-everyday :is(button,input,select){border-radius:1px;box-shadow:none;background:#14232e;color:#e5f1f8;font:500 14px/1.25 Jost,Arial,sans-serif;height:auto;min-height:32px;border:1px solid #36515e;padding:6px 11px;margin:0;text-shadow:none}
#cpr-everyday :is(select,input){width:100%;background:#070f16}
#cpr-everyday select{padding-right:21px}
#cpr-everyday option{background:#0d1923;color:white}
#cpr-everyday button{width:auto;cursor:pointer}
#cpr-everyday button.ed-main{background:#c71e3d;color:white;border-color:#ff3a52;font-weight:700}
#cpr-everyday button:is(.ed-active,.ed-act){color:var(--ed);background:#0c333a;border-color:#32b3ad}
#cpr-everyday button:is(:hover,:focus-visible):not(:disabled){background:#254353;color:white;outline:1px solid var(--ed)}
#cpr-everyday button:disabled{opacity:.42;cursor:default}
#cpr-everyday form{flex:1;display:flex;flex-direction:column;min-height:0;margin:0;gap:0}
#cpr-everyday .ed-bar{padding:10px 16px;border-block:1px solid var(--line);gap:20px}
#cpr-everyday label{display:flex;flex:auto;align-items:center;gap:8px;font-size:14px;color:#b1c8d5}
#cpr-everyday .ed-bar label{max-width:400px}
#cpr-everyday .ed-cols{display:grid;grid-template-columns:34% 1fr;flex:1;min-height:0}
#cpr-everyday :is(aside,article){padding:15px;overflow:auto;scrollbar-color:#345564 #0c151c;scrollbar-width:thin}
#cpr-everyday aside{display:flex;flex-direction:column;border-right:1px solid var(--line);background:#0c171f}
#cpr-everyday .ed-row{margin:9px 0}
#cpr-everyday aside .ed-row button{flex:1}
#cpr-everyday nav{overflow-y:auto;flex:1;scrollbar-width:thin;scrollbar-color:#416778 #0c151c}
#cpr-everyday nav button{width:100%;min-height:40px;padding:8px 9px;display:flex;gap:8px;align-items:center;justify-content:space-between;text-align:left;background:transparent;border:0;border-bottom:1px solid var(--line);white-space:normal;font-size:15px}
#cpr-everyday nav button.ed-selected{border-left:3px solid #fe334c;background:#32202c}
#cpr-everyday nav b{font:13px monospace;white-space:nowrap;flex-shrink:0}
#cpr-everyday :is(strong,b:not(header b),.ed-pdf,.ed-effects){color:var(--ed)}
#cpr-everyday .ed-meta{justify-content:space-between;margin:13px 0 7px}
#cpr-everyday :is(small,footer){font:12px/1.45 monospace;letter-spacing:.7px;text-transform:uppercase;color:#acbdc9}
#cpr-everyday footer{padding:8px 15px;border-top:1px solid var(--line);background:#121f29;text-transform:none;color:#b0d1df}
#cpr-everyday footer.ed-error{color:#ff8594}
#cpr-everyday h2{color:#fff;font:700 25px/1.18 Tektur,Arial;margin:0 0 7px;border:0;letter-spacing:0}
#cpr-everyday p{color:#d1dce3;margin:10px 0;line-height:1.43}
#cpr-everyday .ed-photo{height:115px;position:relative;display:grid;place-items:center;background:linear-gradient(115deg,#182637,#17313e),#14232e;overflow:hidden;border-bottom:2px solid #ff3b55;clip-path:polygon(0 0,97% 0,100% 14%,100% 100%,0 100%)}
#cpr-everyday .ed-photo:before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,#6ecde714 0 1px,transparent 1px 32px),repeating-linear-gradient(0deg,#6ecde714 0 1px,transparent 1px 32px)}
#cpr-everyday .ed-photo img{height:96px;width:96px;object-fit:contain;filter:drop-shadow(0 2px 6px #030607);border:0}
#cpr-everyday .ed-photo span{position:absolute;bottom:0;right:0;padding:3px 9px;background:#d62343;color:white;font:700 12px monospace}
#cpr-everyday:not(.ed-has-book) .ed-pdf,#cpr-everyday.ed-has-book .ed-page,#cpr-everyday.ed-has-cover .ed-drink img{display:none}
#cpr-everyday.ed-has-cover .ed-drink{background:url("COVER") center 48% / cover}
#cpr-everyday .ed-off{padding:40px;flex:1;background:linear-gradient(90deg,#081019 2%,#081019f4 34%,#08101933 92%),url("SYMBOL") right 12% center / 36% auto no-repeat,#101b25}
#cpr-everyday.ed-has-cover .ed-off{background:linear-gradient(90deg,#081019 2%,#081019f4 34%,#08101933 92%),url("COVER") center / cover}
#cpr-everyday .ed-off p{max-width:330px;font-size:17px}
#cpr-everyday .ed-off h2{margin-top:20px;font-size:31px}
#cpr-everyday .ed-rule{background:#13232f;white-space:normal;border-left:3px solid var(--ed);padding:10px 12px;margin:10px 0}
#cpr-everyday .ed-owned{padding:2px 12px 10px;background:#10202a;border:1px solid #254a58;margin:12px 0}
#cpr-everyday .ed-shop{border-top:1px solid var(--line);margin-top:12px;padding:6px 0}
#cpr-everyday .ed-effects{padding:5px 16px;background:#11323b;max-height:62px;overflow:auto}
#cpr-everyday .ed-shop label{display:grid;gap:2px;width:21%}
#cpr-everyday input[type=number]{max-width:110px}
#cpr-everyday label.ed-tick{display:flex;margin:8px 0;width:100%}
#cpr-everyday input[type=checkbox]{width:17px;height:17px;min-height:17px}
#cpr-everyday .ed-pdf{text-decoration:none}
#cpr-everyday .ed-pdf:hover{text-decoration:underline}
.ed-launch{width:100%;flex-basis:100%}
@media(max-width:680px){#cpr-everyday .ed-cols{grid-template-columns:1fr;grid-template-rows:33% 1fr}#cpr-everyday header{font-size:13px}#cpr-everyday .ed-photo{height:75px}#cpr-everyday .ed-shop label{width:43%}}
`
    .replaceAll(
      "SYMBOL",
      foundry.utils.getRoute(
        "systems/cyberpunk-red-core/icons/everyday/enduru.svg",
      ),
    )
    .replaceAll("COVER", foundry.utils.getRoute("everyday-items/cover.png"));
  document.head.append(sheet);
}
