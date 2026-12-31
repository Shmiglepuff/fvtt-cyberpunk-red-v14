export default `
#cpr-city-tools{max-width:calc(100vw - 20px);max-height:calc(100dvh - 26px);border:1px solid #337487;background:#080e18;color:#f4fbff}
#cpr-city-tools .window-content{padding:0;overflow:auto;background:linear-gradient(120deg,#10223180,transparent 58%),#080e18}
.nc-tools{padding:15px 18px 19px;font:14px/1.3 "Segoe UI",sans-serif;container-type:inline-size}
.nc-tools header{display:flex;align-items:center;gap:12px}
.nc-tools header img{width:53px;height:53px;object-fit:cover;object-position:top;border:1px solid #327585;background:#101a29}
.nc-tools header label{flex:1;min-width:0;color:#9ebaca;font-size:12px}
.nc-tools header select{display:block;width:100%;margin-top:4px;background:#111e2c;color:#f1fcff;border:1px solid #344d63;border-radius:2px;font:600 15px "Segoe UI",sans-serif}
.nc-tools header select option{background:#111e2c;color:#fff}
.nc-tools header button{margin-top:18px;border:1px solid #55d7df;color:#83f9fd;padding:0 12px}
.nc-tools section{--accent:#4ceadf}
.nc-tools section:nth-of-type(2){--accent:#ff637d}
.nc-tools section:nth-of-type(3){--accent:#ffe34f}
.nc-tools h3{display:flex;gap:12px;align-items:center;margin:15px 0 7px;border:0;text-shadow:none;color:var(--accent);font:800 12px/1.2 "Segoe UI",sans-serif;letter-spacing:1.6px;text-transform:uppercase}
.nc-tools h3:after{content:"";flex:1;height:1px;background:linear-gradient(90deg,var(--accent),transparent);opacity:.37}
.nc-tools section>div{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
.nc-tools button[data-tool]{display:grid;grid-template-columns:30px minmax(0,1fr) auto;text-align:left;align-items:center;gap:6px;min-height:60px;height:auto;padding:8px 10px;margin:0;border:1px solid #273b50;background:#111b2b;border-radius:2px;font-family:inherit;font-weight:400;color:#eff8ff;white-space:normal;line-height:1.25}
.nc-tools button[data-tool] i{color:var(--accent);font-size:19px;text-align:center;margin:0}
.nc-tools button[data-tool] span{display:grid;gap:3px;grid-column:2/4;grid-row:1;overflow:hidden}
.nc-tools button[data-tool] b{font-size:14px;color:inherit}
.nc-tools button:has(kbd) b{padding-right:60px}
.nc-tools button[data-tool] small{font-size:12px;color:#a8bed2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nc-tools kbd{grid-row:1;grid-column:3;align-self:start;margin:1px 0 0;padding:1px 4px;color:#c0d3e6;background:#0b121e;border:1px solid #36465c;border-radius:3px;font:10px/1.25 monospace;box-shadow:none}
.nc-tools button:disabled{opacity:.55}
.nc-tools button[data-tool]:where(:hover,:focus-visible):enabled{border-color:var(--accent);background:#192d3e;box-shadow:inset 3px 0 var(--accent)}
@container(max-width:510px){.nc-tools section>div{grid-template-columns:1fr}.nc-tools header img{display:none}}
`;
