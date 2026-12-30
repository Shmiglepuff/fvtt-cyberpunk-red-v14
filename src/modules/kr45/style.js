export default `
#cpr-kr45 {--ink:#edf5fa;--muted:#9bb2c3;--ice:#5cf6e0;--acid:#fae541;--edge:#274052;--violet:#fa5d78;max-width:98vw;max-height:96vh;min-width:min(620px,96vw);min-height:420px;color:var(--ink);border:1px solid #277576;background:#090e18}
#cpr-kr45 .window-content{padding:0;overflow:hidden}
#cpr-kr45 .kr{display:grid;grid-template-columns:253px minmax(0,1fr);height:100%;width:100%;flex:1;min-height:0;font:14px/1.45 "Segoe UI",sans-serif;background:radial-gradient(ellipse at 98% -22%,#1d3a47,transparent 58%),#0a111c;color:var(--ink);container-type:inline-size}
.kr aside,.kr main{display:flex;flex-direction:column;min-height:0;min-width:0}
.kr aside{background:#090f19;border-right:1px solid var(--edge);gap:10px;padding:14px 8px 8px}
.kr .sign{font:900 19px/1.2 "Segoe UI",sans-serif;letter-spacing:1px;color:var(--acid);padding:3px 8px;border-left:4px solid var(--violet)}
.kr .sign b{font-size:11px;display:block;color:var(--muted);letter-spacing:2px;margin-top:3px}
.kr nav,.kr .page{overflow:auto;scrollbar-color:#325564 #080c14;scrollbar-width:thin}
.kr nav{display:flex;flex-direction:column;gap:2px;padding:0 3px 6px 0}
.kr .page{padding:18px;flex:1}
.kr .top,.kr .line{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.kr .top{background:#070c159c;border-bottom:1px solid var(--edge);padding:10px 16px}
.kr .top select{flex:1;min-width:0}
.kr .top b,.kr small,.kr .note,.kr label{color:var(--muted);font:500 13px/1.43 "Segoe UI",sans-serif}
.kr .top b,.kr .kicker{color:var(--ice);letter-spacing:1.6px;font-size:11px;font-weight:800;text-transform:uppercase}
.kr .heading{font:800 24px/1.18 "Segoe UI",sans-serif;letter-spacing:-.4px;margin:6px 0 15px;text-wrap:balance}
.kr .part{padding:14px;background:#111e2ce0;border:1px solid var(--edge);border-left:3px solid #26878a;margin-bottom:12px}
.kr .part>strong,.kr .part>div strong{color:var(--ice);font-size:16px}
.kr .part>strong{display:block;margin-bottom:8px}
.kr .note{margin:6px 0;white-space:pre-line}
.kr .line{margin:8px 0}
.kr .line label{flex:1 1 124px;min-width:0}
.kr .line label span{display:block;padding-bottom:4px}
#cpr-kr45 .kr :is(button,input,textarea,select){border-radius:3px;box-shadow:none;background:#0b141f;color:var(--ink);border:1px solid #344d60;min-height:34px;height:auto;line-height:1.35;padding:7px 9px;margin:0;font:600 13px/1.3 "Segoe UI",sans-serif}
#cpr-kr45 .kr :is(input,textarea,select){width:100%;color-scheme:dark;max-width:100%}
#cpr-kr45 .kr select option{background:#101b27;color:var(--ink)}
#cpr-kr45 .kr textarea{resize:vertical;font-weight:400;line-height:1.5}
#cpr-kr45 .kr button{cursor:pointer;flex:none;width:auto;white-space:normal;text-align:left;background:#182c3f}
#cpr-kr45 .kr nav button{border:0;background:transparent;display:flex;gap:10px;justify-content:flex-start;align-items:center;border-left:3px solid transparent;text-wrap:pretty;min-height:37px}
.kr nav button span{font:700 12px monospace;color:#6993a7}
#cpr-kr45 .kr nav button[aria-current=true]{border-left-color:var(--ice);background:linear-gradient(90deg,#164347,#0b252c);color:var(--ice)}
#cpr-kr45 .kr button.go{background:var(--ice);color:#081b21;border-color:transparent;font-weight:800}
#cpr-kr45 .kr button:hover{background:#264a60;color:#fff;outline:1px solid var(--ice)}
#cpr-kr45 .kr :focus-visible{outline:2px solid var(--acid);outline-offset:-1px}
.kr .result{margin:0 16px 0;padding:10px 12px;max-height:116px;overflow:auto;color:#fff6b8;background:#272517;border-left:3px solid var(--acid);white-space:pre-line;overflow-wrap:anywhere}
.kr .result:empty{display:none}
.kr .result.error{color:#ffd3d9;border-color:var(--violet);background:#351a25}
.kr .row{display:flex;gap:7px;align-items:center;padding:6px 0;border-bottom:1px solid var(--edge)}
.kr .row>span{flex:1;overflow-wrap:anywhere}
.kr .row img{height:34px;width:34px;object-fit:contain;background:#0a131e;border:0}
.kr .metric{display:flex;flex-wrap:wrap;gap:6px 18px;font-weight:700;color:var(--acid);padding:9px 0}
.kr .metric span{display:inline-block}
.kr .track{height:9px;background:#060b12;margin:7px 0;overflow:hidden}
.kr .track div{height:100%;background:var(--ice)}
.kr .rail{display:flex;gap:3px;margin:6px 0}
.kr .rail span{flex:1;background:#192e40;border-top:2px solid #527289;padding:8px 4px;overflow-wrap:anywhere;text-align:center}
.kr .rail span.on{border-color:var(--acid);color:var(--acid)}
.kr [hidden]{display:none!important}
@media(max-width:850px){#cpr-kr45 .kr{grid-template-columns:195px minmax(0,1fr)}.kr .page{padding:11px}.kr .heading{font-size:21px}}
`;
