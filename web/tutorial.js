/* 教學動畫：Tutorial.open('parent') 家長版、'admin' 團長版、'install' 放到手機桌面。
   第二個參數 {onDone:fn(reason), device}：reason 是 'skip'（略過、Esc）或 'finish'（看完）；
   device 只給 install 用：'ios'、'android'、'inapp'（LINE 等內建瀏覽器）、'desktop'，省略就自己判斷。
   需要 base.css（顏色變數）、zoo.js（動物）、logo.png 與 icons/app-192.png。畫面全是示範字樣，不含真實帳號。
   所有動作都掛在同一個時鐘上（S.t）：暫停、跳幕、關閉只要停掉或歸零時鐘，沒有散落的計時器。 */
var Tutorial = (function () {
  'use strict';
  var PW = 264, PH = 404; // 手機的設計尺寸，實際大小用 scale 調

  /* ---------- 樣式 ---------- */
  var CSS = `
dialog.tt.tt{position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;border-radius:0;box-shadow:none;overflow:hidden;overscroll-behavior:contain;background:var(--tbg,var(--sky));color:var(--ink);font:500 16px/1.5 var(--body);letter-spacing:.02em;animation:none;transition:background-color .45s}
dialog.tt.tt::backdrop{background:var(--ink)}
.tt *,.tt *::before,.tt *::after{box-sizing:border-box}
:where(.tt) p,:where(.tt) h2,:where(.tt) h3{margin:0;padding:0}
.tt h2,.tt h3{font-family:var(--hand);font-weight:900;letter-spacing:.02em;line-height:1.35}
.tt-in{position:relative;z-index:0;overflow:hidden;overflow:clip;display:flex;flex-direction:column;height:100%;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}
.tt-sr{position:absolute!important;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
/* 後面的奶油大圓與地面：平塗＋粗線 */
.tt-sun{position:absolute;z-index:-1;left:50%;top:50%;width:max(112vw,78vh);aspect-ratio:1;border-radius:50%;background:var(--paper);border:var(--edge);transform:translate(-50%,-48%)}
.tt-ground{position:absolute;z-index:-1;left:-12%;right:-12%;bottom:-20px;height:calc(23% + 20px);background:var(--tground,var(--grass));border:var(--edge);border-radius:50% 50% 0 0/64px 64px 0 0;transition:background-color .45s}
/* 上排：進度點＋關閉 */
.tt-top{display:flex;align-items:center;gap:6px;padding:6px 10px 0 6px;flex:none}
.tt-name{display:none;white-space:nowrap}.tt h2.tt-name{font-size:22px}
.tt-dots{display:flex;flex:1;min-width:0;max-width:460px}
.tt-dot{flex:1 1 44px;min-width:44px;height:44px;padding:0 4px;border:0;background:none;display:flex;align-items:center}
.tt-dot i{display:block;width:100%;height:13px;border-radius:8px;background:var(--sheet);overflow:hidden;border:2.5px solid var(--ink)}
.tt-dot b{display:block;width:100%;height:100%;background:var(--red);transform:scaleX(var(--p,0));transform-origin:0 50%}
.tt-dot[aria-current] i{height:19px;border-radius:10px}
.tt-x{flex:none;margin-left:auto;min-width:50px;height:44px;padding:0 12px;border:var(--edge);border-radius:15px;background:var(--sheet);color:var(--ink);font-size:16px;font-weight:800;line-height:1;letter-spacing:0;white-space:nowrap}
.tt-x:hover{background:var(--wash)}.tt-x:active{background:var(--go)}
.tt-ctl svg{display:block;flex:none}
/* 舞台 */
.tt-stage{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:4px 12px 14px;overflow:hidden}
.tt-host{position:relative;z-index:0;flex:none;display:flex;align-items:flex-end;gap:16px;width:100%;max-width:440px;height:var(--hh);--hh:clamp(96px,17vh,142px);--hw:calc(var(--hh)*.84)}
.tt-host .an{flex:none;width:var(--hw);height:var(--hh);overflow:hidden;display:flex;align-items:flex-end}
.tt-host .zoo{width:100%;animation:tt-up .55s cubic-bezier(.3,1.5,.5,1) both}
.tt-host .zoo.hop{animation:tt-hop .6s ease-out}
.tt-host.r{flex-direction:row-reverse}
.tt-cap{position:relative;flex:1;min-width:0;align-self:center;margin-bottom:10px;padding:11px 10px;border-radius:22px;background:var(--sheet);border:var(--edge);font-size:clamp(20px,5.6vw,25px);font-weight:900;line-height:1.38;letter-spacing:.01em;text-align:center;text-wrap:balance;animation:tt-pop .45s .12s cubic-bezier(.3,1.5,.5,1) both}
.tt-cap span{white-space:nowrap}
.tt-cap::after{content:'';position:absolute;left:-11px;bottom:22px;width:17px;height:17px;background:var(--sheet);border:solid var(--ink);border-width:0 0 3px 3px;border-radius:0 0 0 4px;transform:rotate(45deg)}
.tt-host.r .tt-cap::after{left:auto;right:-11px;border-width:3px 3px 0 0;border-radius:0 4px 0 0}
.tt-pbox{position:relative;z-index:1;flex:none;width:calc(${PW}px*var(--k,1));height:calc(${PH}px*var(--k,1));margin-top:-4px}
.tt-ph{position:absolute;left:0;top:0;width:${PW}px;height:${PH}px;transform:scale(var(--k,1));transform-origin:0 0}
.tt-case{position:absolute;inset:0;border:8px solid var(--ink);border-radius:32px;background:var(--ink);animation:tt-rise .5s cubic-bezier(.3,1.3,.5,1) both}
.tt-scr{position:absolute;inset:0;border-radius:24px;overflow:hidden;background:var(--paper);font-size:15px;line-height:1.5;isolation:isolate}
/* 控制列：跟 base.css 的 .btn 同一套 */
.tt-ctl{flex:none;display:grid;grid-template-columns:1fr 1.25fr 1fr;gap:10px;width:100%;max-width:460px;margin:0 auto;padding:0 12px 16px}
.tt-ctl button{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:0;min-height:50px;padding:5px;border:var(--edge);border-radius:var(--r);font-size:16px;font-weight:800;line-height:1.3;white-space:nowrap;background:var(--sheet);color:var(--ink);box-shadow:0 4px 0 var(--ink);transition:transform 90ms,box-shadow 90ms}
.tt-ctl button.main{background:var(--go)}
.tt-ctl button:active{transform:translateY(3px);box-shadow:0 1px 0 var(--ink)}
.tt-ctl button[disabled]{background:var(--line);color:var(--soft);cursor:default;transform:none;box-shadow:0 4px 0 var(--ink)}
.tt-ctl.two{grid-template-columns:1fr 1fr}
.tt button:focus-visible{outline:4px solid var(--leaf);outline-offset:2px}
.tt .tt-dot:focus-visible{outline-offset:-4px;border-radius:12px}
/* 手指 */
.tt-hand{position:absolute;z-index:9;left:0;top:0;width:52px;height:65px;margin:-5px 0 0 -17px;opacity:0;transition:transform .62s cubic-bezier(.45,.05,.3,1),opacity .2s;pointer-events:none}
.tt-hand.on{opacity:1}
.tt-hand svg{display:block;width:100%;height:100%;overflow:visible;transform-origin:17px 5px;transition:transform .13s}
.tt-hand.down svg{transform:scale(.84)}
.tt-ring{position:absolute;z-index:8;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;border:5px solid var(--red);pointer-events:none;animation:tt-ring .5s ease-out both}
/* 手機裡的小介面 */
.tt-v{position:absolute;inset:0;isolation:isolate;display:flex;flex-direction:column;background:var(--paper)}
.tt-v.slide{transform:translateX(101%);transition:transform .38s cubic-bezier(.3,.9,.4,1)}
.tt-v.rise{z-index:5;transform:translateY(102%);top:22px;border-top:var(--edge);border-radius:24px 24px 0 0;overflow:hidden;transition:transform .46s cubic-bezier(.3,.9,.4,1)}
.tt-v.slide.in,.tt-v.rise.in{transform:none}
.tt-veil{position:absolute;inset:0;background:var(--ink);opacity:0;transition:opacity .3s}.tt-veil.in{opacity:.55}
.tt-bar{flex:none;position:relative;z-index:1;display:flex;align-items:center;justify-content:space-between;height:48px;padding:0 8px 0 11px;background:var(--sky);border-bottom:var(--edge);font-weight:900;font-size:14.5px;letter-spacing:0;white-space:nowrap}
.tt-bar .lk{font-size:12.5px;font-weight:800;padding:4px 6px;border-radius:11px;background:var(--sheet);border:2px solid var(--ink)}
.tt-bar .lk.down{background:var(--go)}
.tt-win{flex:1;min-height:0;overflow:hidden;position:relative}
.tt-roll{padding:13px 14px;display:grid;grid-template-columns:minmax(0,1fr);gap:11px;align-content:start;transition:transform .6s cubic-bezier(.4,0,.2,1)}
.tt-foot{flex:none;position:relative;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 11px 15px;background:var(--sheet);border-top:var(--edge)}
.tt-foot .s{line-height:1.3;white-space:nowrap}.tt-foot .s span{display:block;font-size:12.5px;color:var(--soft);font-weight:700}.tt-foot .s b{font-size:18px;font-weight:900}
.tt em{font-style:normal}
.tt-b{display:flex;align-items:center;justify-content:center;min-height:43px;padding:4px 12px;border:var(--edge);border-radius:15px;background:var(--go);box-shadow:0 4px 0 var(--ink);font-size:15.5px;font-weight:800;line-height:1.3;white-space:nowrap;transition:transform 90ms,box-shadow 90ms,background-color .2s}
.tt-b.q{background:var(--sheet)}.tt-b.warn{background:var(--sheet);color:var(--clay)}.tt-b.ok{background:var(--grass)}
.tt-b.gone{visibility:hidden}
.tt-b.down{transform:translateY(3px);box-shadow:0 1px 0 var(--ink);background:var(--honey)}
.tt-pic{display:block;width:100%;height:auto;border:var(--edge);border-radius:18px;background:var(--sky)}
.tt-pic.flat{border-width:0 0 3px;border-radius:0}
.tt h3.t{font-size:20px}
.tt .so{color:var(--soft);font-size:13.5px;font-weight:600;line-height:1.55}
.tt .fe{font-weight:800}
.tt-hd{display:flex;align-items:center;justify-content:space-between;gap:8px}.tt-hd h2{font-size:22px}
.tt-ste{display:flex;align-items:center;justify-content:space-between}
.tt-ste .l b{display:block;font-size:17px;line-height:1.3}.tt-ste .l span{font-size:12.5px;color:var(--soft);font-weight:600}
.tt-ste .c{display:flex;align-items:center}
.tt-ste .c i{display:grid;place-items:center;width:43px;height:43px;border-radius:14px;background:var(--sheet);border:var(--edge);transition:background-color .15s,transform .1s}
.tt-ste .c i.down{background:var(--go);transform:scale(.9)}
.tt-ste .c b{width:38px;text-align:center;font-size:23px;font-weight:900;line-height:1}
.tt-f{display:grid;grid-template-columns:minmax(0,1fr);gap:3px}.tt-f>b{font-size:14px;font-weight:800;line-height:1.4}
.tt-f .i{display:flex;align-items:center;min-height:39px;padding:4px 11px;border:2px solid var(--ink);border-radius:13px;background:var(--sheet);font-size:15px;font-weight:600;white-space:nowrap;overflow:hidden}
.tt-f .i.hot,.tt-f .i.down{background:var(--wash)}
.tt-f .i.area{white-space:normal;align-items:flex-start;min-height:60px;line-height:1.55}
.tt-f .i u{margin-left:auto;text-decoration:none;color:var(--soft);font-size:13.5px}
.tt-half{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.tt-rows{display:grid;gap:2px;font-size:14px;font-weight:600}.tt-rows div{display:flex;justify-content:space-between;white-space:nowrap}
.tt-tot{display:flex;align-items:baseline;justify-content:space-between;padding-top:4px;border-top:2px solid var(--ink)}.tt-tot b{font-size:30px;font-weight:900;line-height:1.2}.tt-tot b small{font-size:15px;margin-left:3px}
.tt-mark{justify-self:start;padding:7px 11px;white-space:nowrap;letter-spacing:0;border:var(--edge);border-radius:15px;background:var(--honey);font-weight:800;font-size:15px;line-height:1.45}
.tt-mark.beat{animation:tt-beat .5s ease-in-out 4 alternate}
.tt-card{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;padding:12px;border-radius:20px;background:var(--sheet);border:var(--edge)}
.tt-tag{justify-self:start;padding:2px 9px;border:2px solid var(--ink);border-radius:11px;background:var(--grass);font-size:13px;font-weight:800}
.tt-note{position:absolute;z-index:4;left:8px;right:8px;top:12px;display:flex;gap:11px;align-items:center;padding:11px 12px;border-radius:18px;background:var(--sheet);border:var(--edge);transform:translateY(-150%);transition:transform .5s cubic-bezier(.3,1.5,.5,1),background-color .15s}
.tt-note.in{transform:none}.tt-note.down{background:var(--go)}.tt-note b{display:block;font-size:15.5px;line-height:1.4}.tt-note span{font-size:13px;color:var(--soft);font-weight:600}
.tt-note svg{flex:none}
.tt-toast{position:absolute;z-index:5;left:10px;right:10px;bottom:82px;padding:9px 6px;border-radius:14px;background:var(--ink);color:var(--sheet);font-weight:800;font-size:13.5px;text-align:center;white-space:nowrap;letter-spacing:0;opacity:0;transform:translateY(20px);transition:transform .35s cubic-bezier(.3,1.5,.5,1),opacity .2s}
.tt-toast.in{opacity:1;transform:none}
.tt-lock{position:absolute;inset:0;background:var(--blue);display:grid;justify-items:center;align-content:center}.tt-lock b{font-size:52px;font-weight:900;line-height:1.2}.tt-lock span{font-weight:800}
.tt-cal{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;text-align:center;font-size:14px;font-weight:700;line-height:28px}.tt-cal i{font-style:normal;height:28px;border-radius:10px}.tt-cal i.h{color:var(--soft);font-size:12px}.tt-cal i.down,.tt-cal i.on{background:var(--go);font-weight:900;box-shadow:inset 0 0 0 2.5px var(--ink)}
.tt-calv .tt-cal{line-height:32px;font-size:15px}.tt-calv .tt-cal i{height:32px}
.tt-ev{display:grid;padding:7px 13px;border:var(--edge);border-radius:16px;background:var(--grass);font-weight:800;line-height:1.45;transform:scale(0);transition:transform .45s cubic-bezier(.3,1.5,.5,1)}.tt-ev.in{transform:none}.tt-ev span{font-size:13.5px;font-weight:700}
.tt-drop{display:grid;place-items:center;height:92px;border:3px dashed var(--ink);border-radius:18px;background:var(--wash);font-weight:800;text-align:center;overflow:hidden;line-height:1.45}.tt-drop.down{background:var(--go)}.tt-drop small{display:block;font-size:12.5px;color:var(--soft);font-weight:600}
.tt-drop .tt-pic{height:100%;border:0;border-radius:0;animation:tt-pop .45s cubic-bezier(.3,1.5,.5,1) both}.tt-drop.has{border-style:solid}
.tt-opt{display:grid;grid-template-columns:22px 1fr;gap:0 9px;align-items:center;min-height:43px;padding:6px 11px;border:2px solid var(--ink);border-radius:14px;background:var(--sheet);font-weight:800;line-height:1.4;transition:background-color .2s}.tt-opt i{width:21px;height:21px;border:2.5px solid var(--ink);border-radius:50%;background:var(--sheet)}.tt-opt.on{background:var(--honey)}.tt-opt.on i{border-width:6px}.tt-opt.down{background:var(--go)}
.tt-grow{display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:0fr;margin-top:-11px;transition:grid-template-rows .35s,margin .35s}.tt-grow>*{min-height:0;overflow:hidden}.tt-grow.in{grid-template-rows:1fr;margin-top:0}
.tt-p{display:grid;grid-template-columns:30px 1fr auto;align-items:center;gap:0 9px;padding:8px 10px;border-radius:16px;background:var(--sheet);border:2px solid var(--ink);line-height:1.4;transition:background-color .2s}
.tt-p.pay{grid-template-columns:1fr auto;padding:10px 12px}
.tt-p b{font-weight:800;font-size:15.5px;white-space:nowrap}.tt-p span{display:block;font-size:13px;color:var(--soft);font-weight:600;white-space:nowrap}.tt-p .m{font-weight:800;font-size:14.5px}
.tt-p.on{background:var(--honey)}
.tt-p .k{display:grid;place-items:center;width:29px;height:29px;border-radius:10px;border:2.5px solid var(--ink);background:var(--sheet)}.tt-p .k svg{transform:scale(0);transition:transform .25s cubic-bezier(.3,1.8,.5,1)}.tt-p.on .k{background:var(--ink)}.tt-p.on .k svg{transform:none}.tt-p .k.down{transform:scale(.88)}
.tt-pick{position:absolute;left:0;right:0;bottom:0;display:grid;gap:8px;padding:9px 12px 15px;background:var(--sheet);border-top:var(--edge);transform:translateY(105%);transition:transform .4s cubic-bezier(.3,.9,.4,1)}.tt-pick.in{transform:none}.tt-pick strong{font-size:15px;font-weight:800;text-align:center}
.tt-sw{display:grid;justify-items:center;gap:1px;font-weight:800;font-size:13px;line-height:1.3;color:var(--soft)}.tt-sw i{position:relative;width:54px;height:31px;border:var(--edge);border-radius:16px;background:var(--line);transition:background-color .2s}.tt-sw i::after{content:'';position:absolute;left:2px;top:2px;width:21px;height:21px;border:2.5px solid var(--ink);border-radius:50%;background:var(--sheet);transition:transform .25s cubic-bezier(.3,1.6,.5,1)}
.tt-sw.on{color:var(--ink)}.tt-sw.on i{background:var(--grass)}.tt-sw.on i::after{transform:translateX(23px)}
.tt-two{display:grid;grid-template-columns:1fr 1fr;gap:9px}.tt-two div{padding:8px 11px;border:2px solid var(--ink);border-radius:16px;background:var(--wash);font-size:13px;font-weight:700;line-height:1.35;white-space:nowrap}.tt-two b{display:block;font-size:21px;font-weight:900}
.tt-dlg{position:absolute;z-index:4;left:10px;right:10px;top:50%;display:grid;gap:11px;padding:16px 14px 19px;border:var(--edge);border-radius:24px;background:var(--sheet);transform:translateY(-50%) scale(.6);opacity:0;visibility:hidden;transition:transform .4s cubic-bezier(.3,1.5,.5,1),opacity .15s,visibility 0s}.tt-dlg.in{transform:translateY(-50%);opacity:1;visibility:visible}
.tt-dlg h3{font-size:19px;text-align:center}
.tt-li{display:flex;justify-content:space-between;padding:2px 4px;font-weight:700;font-size:15px}.tt-li .g{padding:0 8px;border-radius:8px;background:var(--grass);font-weight:800;font-size:14px}
.tt-env{position:absolute;z-index:6;left:50%;top:60%;width:58px;margin-left:-29px;opacity:0}.tt-env.go{animation:tt-fly 1.1s cubic-bezier(.4,0,.5,1) both}.tt-env.b.go{animation-delay:.18s}
.tt-file{display:flex;align-items:center;gap:10px;padding:10px 11px;border-radius:16px;background:var(--sheet);border:var(--edge);font-weight:800;font-size:13.5px;line-height:1.45;transform:translateY(-70px) scale(.5);opacity:0;transition:transform .5s cubic-bezier(.3,1.4,.5,1),opacity .15s}.tt-file.in{transform:none;opacity:1}.tt-file svg{flex:none}
.tt-chat{background:var(--sky)}.tt-chat .tt-bar{background:var(--sheet)}
.tt-say{justify-self:start;padding:9px 13px;border:var(--edge);border-radius:18px 18px 18px 5px;background:var(--sheet);font-weight:800;opacity:0;transform:scale(.6);transform-origin:0 100%;transition:transform .35s cubic-bezier(.3,1.5,.5,1),opacity .15s}.tt-say.in{opacity:1;transform:none}
.tt-chat .tt-file{justify-self:end;background:var(--honey);transform:translateY(120px)}.tt-chat .tt-file.in{transform:none}
.tt-conf{position:absolute;z-index:3;left:50%;top:26%;width:12px;height:12px;border-radius:4px;border:2px solid var(--ink);opacity:0}.tt-conf.go{animation:tt-conf 1.25s cubic-bezier(.15,.7,.5,1) both}
/* 放到桌面：通用的瀏覽器與桌面示意，不畫任何品牌 */
.tt-url{flex:none;display:flex;align-items:center;gap:8px;height:50px;padding:0 9px;background:var(--sheet);border-bottom:var(--edge)}.tt-url.b{height:58px;padding-bottom:8px;border-bottom:0;border-top:var(--edge)}
.tt-url p{flex:1;min-width:0;height:32px;padding:0 12px;border-radius:16px;background:var(--line);font-size:13px;font-weight:700;line-height:32px;text-align:center;white-space:nowrap}
.tt-ico{flex:none;display:grid;place-items:center;width:42px;height:42px;border-radius:13px;transition:background-color .15s}.tt-ico.down,.tt-ico.on{background:var(--go);box-shadow:inset 0 0 0 2.5px var(--ink)}
.tt-menu{position:absolute;z-index:4;right:8px;width:206px;padding:5px;border:var(--edge);border-radius:18px;background:var(--sheet);transform:scale(.3);opacity:0;transition:transform .3s cubic-bezier(.3,1.4,.5,1),opacity .12s}.tt-menu.t{top:46px;transform-origin:92% 0}.tt-menu.b{bottom:58px;transform-origin:92% 100%}.tt-menu.in{transform:none;opacity:1}
.tt-mi{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px;padding:5px 12px;border-radius:13px;font-size:15px;font-weight:700;line-height:1.35;white-space:nowrap;color:var(--soft)}.tt-mi.key{color:var(--ink);font-weight:900}.tt-mi small{display:block;font-size:12.5px;font-weight:700}.tt-mi.down,.tt-mi.on{background:var(--go);box-shadow:inset 0 0 0 2.5px var(--ink)}
.tt-list{border:2px solid var(--ink);border-radius:17px;background:var(--sheet);overflow:hidden}.tt-list .tt-mi{border-radius:0;min-height:48px}.tt-list .tt-mi+.tt-mi{border-top:2px solid var(--line)}
.tt-app{display:flex;align-items:center;gap:12px;font-size:17px;font-weight:900;line-height:1.35}.tt-app img,.tt-home img{display:block;width:58px;height:58px;max-width:none;border-radius:15px;border:2.5px solid var(--ink)}.tt-app small{display:block;font-size:12.5px;color:var(--soft);font-weight:700}
.tt-home{position:absolute;inset:0;display:grid;grid-template-columns:repeat(3,58px);justify-content:space-between;align-content:start;gap:16px 0;padding:34px 17px;background:var(--blue)}.tt-home>i{width:58px;height:58px;margin-bottom:22px;border-radius:15px;background:var(--sheet);opacity:.55}
.tt-goose{position:relative;width:58px;text-align:center;font-size:13px;font-weight:900;line-height:22px;white-space:nowrap;transform:scale(0);transition:transform .55s cubic-bezier(.3,1.7,.5,1)}.tt-goose.in{transform:none}.tt-goose img.down{filter:brightness(.85)}
.tt-v.zoom{z-index:5;transform:scale(0);transform-origin:50% 55%;border-radius:24px;overflow:hidden;transition:transform .35s cubic-bezier(.3,.9,.4,1)}.tt-v.zoom.in{transform:none}
/* 播完：logo 原圖 */
.tt-end{position:absolute;inset:0;z-index:7;display:grid;align-content:center;justify-items:center;gap:16px;padding:16px;background:var(--paper);font-size:20px;font-weight:900;line-height:1.5;text-align:center;animation:tt-fade .25s both}
.tt-end img{display:block;width:200px;height:auto;max-width:none;animation:tt-pop .6s .1s cubic-bezier(.3,1.5,.5,1) both}
@keyframes tt-up{from{transform:translateY(105%)}to{transform:none}}
@keyframes tt-side{from{transform:translateX(var(--from))}to{transform:none}}
@keyframes tt-hop{0%,100%{transform:none}30%{transform:translateY(-8%) rotate(-4deg)}60%{transform:none}80%{transform:translateY(-4%) rotate(3deg)}}
@keyframes tt-pop{from{transform:scale(.4);opacity:0}to{transform:none;opacity:1}}
@keyframes tt-fade{from{opacity:0}to{opacity:1}}
@keyframes tt-rise{from{transform:translateY(50px) scale(.94)}to{transform:none}}
@keyframes tt-ring{from{transform:scale(.3);opacity:1}to{transform:scale(1.5);opacity:0}}
@keyframes tt-beat{from{transform:none}to{transform:scale(1.06) rotate(-1.5deg)}}
@keyframes tt-fly{0%{opacity:1;transform:scale(.4)}35%{opacity:1;transform:translateY(-30px) scale(1.15)}100%{opacity:1;transform:translate(150px,-330px) rotate(16deg) scale(.8)}}
@keyframes tt-conf{0%{opacity:1;transform:scale(.4)}70%{opacity:1}100%{opacity:0;transform:translate(var(--x),var(--y)) rotate(var(--a))}}
/* 寬畫面：主持人站在手機旁邊，從手機後面探出來 */
@media (min-width:760px) and (min-aspect-ratio:11/10),(min-width:560px) and (max-height:480px){
  .tt-name{display:block}
  .tt-top{display:grid;grid-template-columns:1fr minmax(0,460px) 1fr;padding:12px 20px 0 28px;gap:20px}
  .tt-dots{width:100%}.tt-x{justify-self:end}
  .tt-sun{width:min(92vw,112vh)}
  .tt-host{position:absolute;top:0;bottom:14px;right:calc(50% + ${PW / 2}px*var(--k,1));left:auto;width:min(400px,calc(50vw - ${PW / 2}px*var(--k,1) - 16px));max-width:none;height:auto;flex-direction:column-reverse;align-items:flex-end;justify-content:center;gap:22px}
  .tt-host.r{left:calc(50% + ${PW / 2}px*var(--k,1));right:auto;flex-direction:column-reverse;align-items:flex-start}
  .tt-host .an{width:min(290px,80%,44vh);height:auto;overflow:visible;margin-right:-26px;--from:70%}
  .tt-host.r .an{margin:0 0 0 -26px;--from:-70%}
  .tt-host .zoo{animation-name:tt-side}
  .tt-cap,.tt-host.r .tt-cap{flex:none;align-self:stretch;margin:0 30px 0 0;padding:20px 12px;font-size:clamp(20px,2.5vw,34px);border-radius:28px}
  .tt-host.r .tt-cap{margin:0 0 0 30px}
  .tt-cap::after,.tt-host.r .tt-cap::after{left:auto;right:84px;bottom:-11px;border-width:0 3px 3px 0;border-radius:0 0 4px 0;transform:rotate(45deg)}
  .tt-host.r .tt-cap::after{right:auto;left:84px}
  .tt-pbox{margin-top:0}
  .tt-ctl{padding-bottom:22px;gap:16px}
}
@media (max-width:359px){.tt-top{gap:0;padding-inline:3px}.tt-dot{padding:0 3px}.tt-x{padding:0 5px;font-size:15px}.tt.over.many .tt-dots{display:none}.tt.over.many .tt-name{display:block;padding-left:9px}.tt.over.many .tt-x{margin-right:6px}.tt-ctl{gap:8px;padding-inline:10px}.tt-ctl button{font-size:15px;gap:2px;letter-spacing:0}.tt-ctl button:not(.main) svg{width:16px;height:16px}}
@media (max-height:480px){.tt-ctl{padding-bottom:10px}.tt-ctl button{min-height:44px}.tt-top{padding-top:0}.tt-host .an{width:74px}.tt-host{gap:14px}.tt-cap,.tt-host.r .tt-cap{padding:8px;font-size:18px}}
dialog.tt.tt.still,.tt.still *,.tt.still *::before,.tt.still *::after{animation:none!important;transition:none!important}
.tt.still .tt-conf,.tt.still .tt-env,.tt.still .tt-ring{display:none}
`;

  /* ---------- 圖 ---------- */
  var INK = '#3a2c24';
  function ic(d, s, w) { return '<svg viewBox="0 0 24 24" width="' + (s || 22) + '" height="' + (s || 22) + '" fill="none" stroke="currentColor" stroke-width="' + (w || 3) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  function mail(w) { return '<svg viewBox="0 0 40 30" width="' + w + '" height="' + w * .75 + '"><rect x="1.5" y="1.5" width="37" height="27" rx="6" fill="#f8df52" stroke="' + INK + '" stroke-width="3"/><path d="M4 6l16 11L36 6" fill="none" stroke="' + INK + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>'; }
  var I = {
    prev: ic('M15 5l-7 7 7 7', 20), next: ic('M9 5l7 7-7 7', 20), again: ic('M5 12a7 7 0 1 0 2.3-5.2M5 4v4h4', 20),
    play: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M7 5l12 7-12 7Z" fill="currentColor" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/></svg>',
    pause: ic('M8 5v14M16 5v14', 20, 5),
    plus: ic('M5 12h14M12 5v14', 20), minus: ic('M5 12h14', 20), tick: ic('M5 13l5 5 9-11', 19, 4).replace('currentColor', '#fff'),
    hand: '<svg viewBox="0 0 48 60"><path d="M14 46h25v12H14Z" fill="#dc6a4e" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/><path d="M9.5 10.5a6.5 6.5 0 0 1 13 0V23c1-2 8-2 8.5 1.5 1.5-2 7-1.5 7.5 2 1.5-1.5 6-1 6 3V37c0 7-4.5 12-11 12H21c-5 0-8-2.500-10.5-7L4 32.5c-2-4 2.5-7 5.5-4Z" fill="#fff" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/><path d="M22.5 23v8M31 25v6.500M38.500 27v5.500" fill="none" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/></svg>',
    share: ic('M12 15V3M7.5 7L12 2.5 16.5 7M7 11H5v10h14V11h-2', 27, 2.4), dots: '<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor"><circle cx="12" cy="5" r="2.4"/><circle cx="12" cy="12" r="2.4"/><circle cx="12" cy="19" r="2.4"/></svg>', add: ic('M4 4h16v16H4ZM12 8v8M8 12h8', 22, 2.4),
    sheet: '<svg viewBox="0 0 34 42" width="36" height="44"><path d="M6 2h15l11 11v23a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4Z" fill="#9ccf78" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/><path d="M8 20h18M8 27h18M8 34h18M15 18v18" stroke="' + INK + '" stroke-width="2.2"/></svg>'
  };
  // 示範照片：平塗的森林、杯子
  function pic(kind, hh, cls) {
    var ln = ' stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"', a = kind === 'pot'
      ? '<path fill="#fbcf9f" d="M0 0h220v120H0z"/><path fill="#c98b55"' + ln + ' d="M-4 88h228v40H-4z"/><path fill="#dc6a4e"' + ln + ' d="M52 34h66v46q0 18-18 18H70q-18 0-18-18Z"/><path fill="#fff8e3"' + ln + ' d="M52 52h66v13H52z"/><path d="M118 46q24-2 22 18-2 16-22 16" fill="none"' + ln + '/><path fill="#6fbff2"' + ln + ' d="M158 62h38l-5 34h-28z"/>'
      : '<path fill="#a9dbf8" d="M0 0h220v120H0z"/><circle cx="180" cy="26" r="14" fill="#f8df52"' + ln + '/><path fill="#9ccf78"' + ln + ' d="M-4 88Q56 48 118 78t106-6v56H-4z"/><path fill="#c98b55"' + ln + ' d="M42 68h10v32H42zM150 62h11v36h-11z"/><circle cx="47" cy="50" r="23" fill="#7cb558"' + ln + '/><circle cx="156" cy="46" r="25" fill="#7cb558"' + ln + '/><path fill="#dc6a4e"' + ln + ' d="M78 104l25-38 25 38z"/><path fill="' + INK + '" d="M95 104l8-18 8 18z"/>';
    return '<svg class="tt-pic ' + (cls || '') + '" viewBox="0 0 220 ' + (hh || 112) + '" preserveAspectRatio="xMidYMid slice">' + a + '</svg>';
  }
  function cal(id) { // 2027 年 3 月，1 日是週一
    var s = '日一二三四五六'.split('').map(function (x) { return '<i class="h">' + x + '</i>'; }).join('') + '<i></i>';
    for (var i = 1; i <= 31; i++) s += '<i data-d="' + id + i + '">' + i + '</i>';
    return '<div class="tt-cal">' + s + '</div>';
  }
  function field(name, k, unit, area) { return '<div class="tt-f"><b>' + name + '</b><div class="i' + (area ? ' area' : '') + '" data-i="' + k + '"><span data-k="' + k + '"></span>' + (unit ? '<u>' + unit + '</u>' : '') + '</div></div>'; }
  function step(name, fee, k) { return '<div class="tt-ste"><div class="l"><b>' + name + '</b><span>每位 ' + fee + ' 元</span></div><div class="c"><i>' + I.minus + '</i><b data-k="' + k + '">1</b><i data-k="' + k + '+">' + I.plus + '</i></div></div>'; }
  function person(k, name, size, sum, on) { return '<div class="tt-p' + (on ? ' on' : '') + '" data-k="p' + k + '"><div class="k" data-k="c' + k + '">' + I.tick + '</div><div><b>' + name + '</b><span>' + size + '</span></div><div class="m">' + sum + '</div></div>'; }
  function people(on) { return person(1, '小安媽媽', '2 大 2 小', '$1,200', on) + person(2, '阿樂媽媽', '1 大 1 小', '$600', on) + person(3, '小米爸爸', '1 大 2 小', '$850'); }
  function paid(k, name, sum) { return '<div class="tt-p pay"><div><b>' + name + '</b><span>' + sum + '</span></div><div class="tt-sw" data-k="s' + k + '"><i data-k="t' + k + '"></i><em data-k="e' + k + '">未付款</em></div></div>'; }
  function li(a, b, cls) { return '<div class="tt-li"><span>' + a + '</span><span class="' + (cls || '') + '">' + b + '</span></div>'; }
  var TITLE = '<h3 class="t">森林裡的一天</h3>', WHEN = '上課日 3月20日（週六）<br>上午10:00';
  var TOP = '<div class="tt-bar"><span>鼠牛虎兔龍蛇歡樂營</span><span class="lk" data-k="mine">我的報名</span></div>';
  var COST = '<div class="tt-rows"><div><span>大人 350 元 × 2</span><span>700 元</span></div><div><span>小孩 250 元 × 2</span><span>500 元</span></div></div><div class="tt-tot"><span class="fe">合計</span><b>1,200<small>元</small></b></div>';
  var FILE = I.sheet + '<span>森林裡的一天_<br>3月20日_名單.xlsx</span>';
  var ROSTER = '<div class="tt-roll" style="padding-top:14px;gap:9px">' + TITLE + '<h3 style="font-size:16px">等待確認 3 組</h3>';

  /* ---------- 分幕：steps 是 [毫秒, 動作]，c 是下面的動作工具 ---------- */
  var SHOWS = {
    parent: { name: '怎麼報課', end: '找一堂課，<br>一起來玩', scenes: [
      { who: 'rat', bg: 'sky', ground: 'grass', cap: ['選一堂課，', '按「報名', '這堂課」'], ms: 7600,
        html: '<div class="tt-v">' + TOP + '<div class="tt-win"><div class="tt-roll" data-k="list">' + pic('pot') + '<h3 class="t">捏一個自己的杯子</h3><p class="so">上課日 3月13日（週六）</p>' +
            '<div data-k="card" style="margin-top:8px">' + pic('wood') + '</div>' + TITLE + '<p class="so">' + WHEN + '</p></div></div></div>' +
          '<div class="tt-v slide" data-k="course"><div class="tt-win">' + pic('wood', 0, 'flat') + '<div class="tt-roll">' + TITLE + '<p class="so">' + WHEN + '<br>森林步道口集合</p><p class="so">一起找葉子、聽鳥叫。</p></div></div>' +
            '<div class="tt-foot"><div class="s"><span>大人 350 元</span><span>小孩 250 元</span></div><div class="tt-b" data-k="join">報名這堂課</div></div></div>',
        steps: [
          [600, function (c) { c.move(190, 300); }], [1350, function (c) { c.press(true); c.move(190, 130); c.scroll('list', 'end'); }], [2050, function (c) { c.press(false); }],
          [2350, function (c) { c.move('card'); }], [3200, function (c) { c.tap('card', function () { c.on('course'); }); }],
          [4400, function (c) { c.move('join'); }], [5400, function (c) { c.tap('join', c.hop); }]] },
      { who: 'ox', bg: 'sun', ground: 'red', cap: ['按＋選人數，', '填好資料', '再送出'], ms: 10600,
        html: '<div class="tt-v"><div class="tt-bar" style="background:var(--paper)"><h2 style="font-size:20px">報名</h2>' + ic('M6 6l12 12M18 6L6 18', 20) + '</div><div class="tt-win"><div class="tt-roll" data-k="form">' +
            '<p class="fe">森林裡的一天</p>' + step('大人', 350, 'ad') + step('小孩', 250, 'ch') + field('姓名', 'name') + field('電話', 'tel') + field('Email', 'mail') + '</div></div>' +
          '<div class="tt-foot"><div class="s"><span data-k="cnt">合計 1 大 1 小</span><b><em data-k="sum">600</em> 元</b></div><div class="tt-b" data-k="send">送出報名</div></div></div>',
        steps: [
          [600, function (c) { c.move('ad+'); }], [1500, function (c) { c.tap('ad+', function () { c.text('ad', 2); c.text('cnt', '合計 2 大 1 小'); c.count('sum', 600, 950, 450); }); }],
          [2400, function (c) { c.move('ch+'); }], [3200, function (c) { c.tap('ch+', function () { c.text('ch', 2); c.text('cnt', '合計 2 大 2 小'); c.count('sum', 950, 1200, 450); c.hop(); }); }],
          [4300, function (c) { c.hide(); c.scroll('form', 'end'); }],
          [5000, function (c) { c.type('name', '小安媽媽', 600); }], [5800, function (c) { c.type('tel', '0900-000-000', 700); }], [6700, function (c) { c.type('mail', 'mama@example.com', 800); }],
          [7700, function (c) { c.move('send'); }], [8700, function (c) { c.tap('send', function () { c.text('send', '正在送出…'); }); }]] },
      { who: 'tiger', bg: 'grass', ground: 'grass-deep', cap: ['等團長確認，', '錄取前', '可自行取消'], ms: 7600,
        html: '<div class="tt-v">' + TOP + '<div class="tt-roll">' + pic('wood') + TITLE + '</div></div><div class="tt-veil" data-k="veil"></div>' +
          '<div class="tt-v rise" data-k="done"><div class="tt-roll" style="padding-top:12px;gap:9px"><h2 style="font-size:27px">報名成功</h2><p style="font-size:14.5px;font-weight:600">已收到你的報名，<br>請等團長確認錄取。</p>' +
            '<p class="tt-mark" data-k="until">3月17日（週三）前，<br>還沒錄取都可以自行取消</p>' + COST + '<div class="tt-b" data-k="ok">知道了</div></div></div>',
        steps: [
          [500, function (c) { c.on('veil'); c.on('done'); }], [850, function (c) { c.confetti(); c.hop(); }],
          [2200, function (c) { c.move('until', .93, .8); }], [3000, function (c) { c.on('until', 'beat'); }],
          [5000, function (c) { c.move('ok'); }], [5900, function (c) { c.tap('ok'); }]] },
      { who: 'rabbit', bg: 'pink', ground: 'blue', cap: ['打開通知，', '照畫面', '付款就好'], ms: 9600,
        html: '<div class="tt-lock"><b>12:30</b><span>3月10日 週三</span></div>' +
          '<div class="tt-note" data-k="note">' + mail(40) + '<div><b>錄取與付款方式</b><span>森林裡的一天</span></div></div>' +
          '<div class="tt-v rise" data-k="adm"><div class="tt-win"><div class="tt-roll" data-k="roll" style="padding-top:12px;gap:9px"><h2 style="font-size:26px">錄取了</h2><p style="font-size:14.5px;font-weight:600">位子幫你留好了。</p>' + COST +
            '<div class="tt-card" style="gap:10px;padding-bottom:16px;background:var(--wash)"><p class="fe" style="font-size:16px">付款方式</p><p style="font-weight:700;line-height:1.45;font-size:14px">示範銀行（000）<br><b style="font-size:20px;font-weight:900">000-1234-5678</b></p>' +
            '<div class="tt-b q" data-k="copy">複製帳號</div><div class="tt-b" data-k="line">開啟 LINE Pay</div></div></div></div></div>',
        steps: [
          [600, function (c) { c.on('note'); }], [900, function (c) { c.hop(); }], [1200, function (c) { c.move('note'); }], [2200, function (c) { c.tap('note', function () { c.on('adm'); c.on('note', 'in', false); }); }],
          [3600, function (c) { c.hide(); c.scroll('roll', 'end'); }],
          [4600, function (c) { c.move('copy'); }], [5500, function (c) { c.tap('copy', function () { c.text('copy', '已複製'); c.on('copy', 'ok'); }); }],
          [6900, function (c) { c.move('line'); }], [7800, function (c) { c.tap('line', c.hop); }]] },
      { who: 'dragon', bg: 'tiger', ground: 'grass', cap: ['加進行事曆，', '要取消就', '通知團長'], ms: 10400,
        html: '<div class="tt-v">' + TOP + '<div class="tt-roll">' + pic('wood') + TITLE + '<p class="so">' + WHEN + '</p></div></div>' +
          '<div class="tt-v slide" data-k="list"><div class="tt-bar"><span style="font-size:18px">我的報名</span></div><div class="tt-roll"><div class="tt-card" style="gap:9px;padding-bottom:16px"><span class="tt-tag">已錄取，已付款</span>' + TITLE + '<p class="so">' + WHEN + '，2 大 2 小</p>' +
            '<div class="tt-b q" data-k="gcal">加入 Google 行事曆</div><p class="so" style="margin-top:4px;color:var(--ink)" data-k="ask">錄取後要取消，請通知團長</p><div class="tt-b warn" data-k="cancel">通知團長要取消</div></div></div></div>' +
          '<div class="tt-v slide tt-calv" data-k="cal"><div class="tt-bar" style="background:var(--sheet)"><span style="font-size:18px">我的行事曆</span></div><div class="tt-roll" style="gap:8px"><h3 class="t">3月</h3>' + cal('g') + '<div class="tt-ev" data-k="ev">森林裡的一天<span>上課日 3月20日 10:00</span></div></div></div>',
        steps: [
          [600, function (c) { c.move('mine'); }], [1400, function (c) { c.tap('mine', function () { c.on('list'); }); }],
          [2400, function (c) { c.move('gcal'); }], [3250, function (c) { c.tap('gcal', function () { c.on('cal'); c.hide(); }); }],
          [4150, function (c) { c.on('[data-d=g20]', 'on'); c.on('ev'); c.hop(); }],
          [5900, function (c) { c.on('cal', 'in', false); }], [6600, function (c) { c.move('cancel'); }], [7600, function (c) { c.tap('cancel', function () { c.html('ask', '已經通知團長你想取消，<br>等團長回覆。'); c.on('cancel', 'gone'); c.hide(); c.hop(); }); }]] }
    ] },
    admin: { name: '團長教學', end: '學會了，<br>開課去', scenes: [
      { who: 'ox', bg: 'sun', ground: 'grass', cap: ['新增課程：', '照片、說明、', '費用'], ms: 10800,
        html: '<div class="tt-v"><div class="tt-roll" style="padding-top:18px"><div class="tt-hd"><h2>課程</h2><div class="tt-b" data-k="new">新增課程</div></div><div class="tt-card">' + pic('pot', 90) + '<span class="tt-tag">已上架</span><h3 style="font-size:18px">捏一個自己的杯子</h3><p class="so">上課日 3月13日（六）</p></div></div></div>' +
          '<div class="tt-v slide" data-k="edit"><div class="tt-win"><div class="tt-roll" data-k="form"><h2 style="font-size:22px">新增課程</h2>' + field('課程名稱', 'title') +
            '<div class="tt-f"><b>照片</b><div class="tt-drop" data-k="photo"><span>選一張照片<small>橫的照片最好看</small></span></div></div>' + field('課程說明', 'desc', '', true) +
            '<div class="tt-half">' + field('大人一位', 'af', '元') + field('小孩一位', 'cf', '元') + '</div></div></div></div>',
        steps: [
          [600, function (c) { c.move('new'); }], [1500, function (c) { c.tap('new', function () { c.on('edit'); c.hide(); }); }],
          [2300, function (c) { c.type('title', '森林裡的一天', 700); }],
          [3200, function (c) { c.move('photo'); }], [4100, function (c) { c.tap('photo', function () { c.html('photo', pic('wood')); c.on('photo', 'has'); c.hop(); }); }],
          [5200, function (c) { c.hide(); c.scroll('form', 'end'); }],
          [6000, function (c) { c.type('desc', '穿好走的鞋，帶水壺和一條小毛巾。', 1300); }],
          [7600, function (c) { c.type('af', '350', 450); }], [8300, function (c) { c.type('cf', '250', 450); }], [9000, function (c) { c.hop(); }]] },
      { who: 'rabbit', bg: 'pink', ground: 'blue', cap: ['填取消期限，', '再選', '何時發布'], ms: 11400,
        html: '<div class="tt-v"><div class="tt-win"><div class="tt-roll" data-k="form"><div class="tt-f"><b style="font-size:16px">可自行取消到</b><div class="i" data-k="date"><span data-k="dv">請選日期</span></div></div>' +
            '<div data-k="calbox" class="tt-grow"><div>' + cal('c') + '</div></div><p class="so" data-k="tip">還沒錄取的家長，<br>這天前可以自己取消。</p>' +
            '<h3 style="font-size:17px">發布</h3><div class="tt-opt on" data-k="now"><i></i><span>立刻發布</span></div><div class="tt-opt" data-k="later"><i></i><span>預約發布</span></div>' +
            '<div class="tt-grow" data-k="when"><div><div class="tt-f"><b>什麼時候發布</b><div class="i">3月1日 20:00</div></div></div></div></div></div>' +
          '<div class="tt-foot"><div class="tt-b" data-k="save" style="flex:1">立刻發布</div></div></div><div class="tt-toast" data-k="toast">已預約，3月1日（一） 20:00 發布</div>',
        steps: [
          [600, function (c) { c.move('date'); }], [1400, function (c) { c.tap('date', function () { c.on('calbox'); }); }],
          [2400, function (c) { c.move('[data-d=c17]'); }], [3300, function (c) { c.tap('[data-d=c17]', function () { c.on('[data-d=c17]', 'on'); c.text('dv', '2027年3月17日'); }); }],
          [4100, function (c) { c.hide(); c.on('calbox', 'in', false); c.html('tip', '3月17日（三）晚上 11:59 前，<br>還沒錄取都可以自己取消。'); }],
          [5600, function (c) { c.move('later'); }], [6500, function (c) { c.tap('later', function () { c.on('now', 'on', false); c.on('later', 'on'); c.on('when'); c.text('save', '預約發布'); }); }],
          [7100, function (c) { c.scroll('form', 'end'); }],
          [7900, function (c) { c.move('save'); }], [8800, function (c) { c.tap('save', function () { c.on('toast'); c.hop(); }); }]] },
      { who: 'tiger', bg: 'sky', ground: 'grass', cap: ['打開名單，', '勾選要錄取', '的家長'], ms: 7600,
        html: '<div class="tt-v"><div class="tt-roll" style="padding-top:16px"><h2 style="font-size:22px">要處理的事</h2><div class="tt-card" style="padding-bottom:16px">' + pic('wood', 90) + TITLE + '<p class="fe">3 組等你確認</p><div class="tt-b" data-k="see">看名單</div></div></div></div>' +
          '<div class="tt-v slide" data-k="ros">' + ROSTER + people() + '</div><div class="tt-pick" data-k="bar"><strong data-k="n">選了 1 組，2 大 2 小</strong><div class="tt-b">錄取並寄付款通知</div></div></div>',
        steps: [
          [600, function (c) { c.move('see'); }], [1500, function (c) { c.tap('see', function () { c.on('ros'); }); }],
          [2500, function (c) { c.move('c1'); }], [3400, function (c) { c.tap('c1', function () { c.on('p1', 'on'); c.on('bar'); }); }],
          [4300, function (c) { c.move('c2'); }], [5100, function (c) { c.tap('c2', function () { c.on('p2', 'on'); c.text('n', '選了 2 組，3 大 3 小'); c.hop(); }); }],
          [6000, function (c) { c.hide(); }]] },
      { who: 'rat', bg: 'tiger', ground: 'red', cap: ['按一次，', '錄取加通知', '都完成'], ms: 9600,
        html: '<div class="tt-v">' + ROSTER + people(true) + '</div><div class="tt-pick in"><strong>選了 2 組，3 大 3 小</strong><div class="tt-b" data-k="both">錄取並寄付款通知</div></div></div><div class="tt-veil" data-k="veil"></div>' +
          '<div class="tt-dlg" data-k="ask"><h3>錄取並寄付款通知<br>給這 2 組？</h3><div>' + li('小安媽媽', '$1,200') + li('阿樂媽媽', '$600') + '</div><div class="tt-b" data-k="yes">錄取並寄出</div><div class="tt-b q">先不要</div></div>' +
          '<div class="tt-dlg" data-k="res"><h3>付款通知都寄出了</h3><div>' + li('小安媽媽', '已寄出', 'g') + li('阿樂媽媽', '已寄出', 'g') + '</div><div class="tt-b" data-k="fin">完成</div></div>' +
          '<div class="tt-env" data-k="env">' + mail(58) + '</div><div class="tt-env b" data-k="env2">' + mail(58) + '</div>',
        steps: [
          [700, function (c) { c.move('both'); }], [1700, function (c) { c.tap('both', function () { c.on('veil'); c.on('ask'); }); }],
          [3000, function (c) { c.move('yes'); }], [4000, function (c) { c.tap('yes', function () { c.text('yes', '寄送中'); }); }],
          [4700, function (c) { c.on('ask', 'in', false); c.on('env', 'go'); c.on('env2', 'go'); c.hide(); }], [5800, function (c) { c.on('res'); c.hop(); }],
          [7000, function (c) { c.move('fin'); }], [7900, function (c) { c.tap('fin'); }]] },
      { who: 'dragon', bg: 'grass', ground: 'grass-deep', cap: ['收到錢，', '就打開', '「已付款」'], ms: 7400,
        html: '<div class="tt-v"><div class="tt-roll" style="padding-top:15px">' + TITLE + '<div class="tt-two"><div>應收<b>$1,800</b></div><div>已收<b>$<em data-k="got">0</em></b></div></div><h3 style="font-size:16px">已錄取 2 組</h3>' + paid(1, '小安媽媽', '$1,200') + paid(2, '阿樂媽媽', '$600') + '</div></div><div class="tt-toast" data-k="toast" style="bottom:22px">小安媽媽 已付款</div>',
        steps: [
          [700, function (c) { c.move('t1'); }], [1700, function (c) { c.tap('t1', function () { c.on('s1', 'on'); c.text('e1', '已付款'); c.count('got', 0, 1200, 600); c.on('toast'); }); }],
          [3400, function (c) { c.move('t2'); }], [4300, function (c) { c.tap('t2', function () { c.on('s2', 'on'); c.text('e2', '已付款'); c.count('got', 1200, 1800, 600); c.text('toast', '阿樂媽媽 已付款'); c.hop(); }); }],
          [5600, function (c) { c.hide(); }]] },
      { who: 'snake', bg: 'sky', ground: 'sun', cap: ['按「下載', '名單」，', '傳給老師'], ms: 9000,
        html: '<div class="tt-v"><div class="tt-roll" style="padding-top:15px">' + TITLE + '<div class="tt-two"><div>已錄取<b style="font-size:19px">3 大 3 小</b></div><div>已收<b style="font-size:19px">$1,800</b></div></div>' +
            '<div class="tt-half" style="padding-bottom:4px"><div class="tt-b q" data-k="dl" style="padding-inline:0">下載名單</div><div class="tt-b q" data-k="send" style="padding-inline:0">傳給老師</div></div>' +
            '<p class="so">給老師的 Excel，<br>只有已錄取的 2 組。</p><div class="tt-file" data-k="file">' + FILE + '</div></div></div><div class="tt-toast" data-k="toast" style="bottom:16px">名單已下載</div>' +
          '<div class="tt-v slide tt-chat" data-k="chat"><div class="tt-bar"><span style="font-size:18px">老師</span></div><div class="tt-roll" style="padding-top:20px;gap:14px"><div class="tt-file" data-k="sent">' + FILE + '</div><div class="tt-say" data-k="say">收到名單了，謝謝！</div></div></div>',
        steps: [
          [600, function (c) { c.move('dl'); }], [1500, function (c) { c.tap('dl', function () { c.on('file'); c.on('toast'); c.hop(); }); }],
          [3400, function (c) { c.on('toast', 'in', false); c.move('send'); }], [4300, function (c) { c.tap('send', function () { c.on('chat'); c.hide(); }); }],
          [5100, function (c) { c.on('sent'); }], [6200, function (c) { c.on('say'); c.hop(); }]] }
    ] }
  };

  /* ---------- 放到手機桌面：依裝置 ---------- */
  var ICON = '<img src="icons/app-192.png" alt="" width="58" height="58">';
  var SITE = '<div class="tt-bar"><span>鼠牛虎兔龍蛇歡樂營</span></div><div class="tt-win"><div class="tt-roll">' + pic('wood') + TITLE + '<p class="so">' + WHEN + '</p></div></div>';
  function mi(t, key, right) { return '<div class="tt-mi' + (key ? ' key" data-k="' + key : '') + '"><span>' + t + '</span>' + (right || '') + '</div>'; }
  function home(bg, ground, ms) { // 桌面出現大鵝 → 點開 → 開通知
    return { who: 'dragon', bg: bg, ground: ground, cap: ['點桌面的大鵝，', '再開', '手機通知'], ms: ms,
      html: '<div class="tt-home"><i></i><i></i><i></i><i></i><div class="tt-goose" data-k="goose">' + ICON.replace('<img', '<img data-k="icon"') + '歡樂營</div><i></i><i></i><i></i><i></i></div>' +
        '<div class="tt-v zoom" data-k="app"><div class="tt-bar"><span>鼠牛虎兔龍蛇歡樂營</span></div><div class="tt-roll">' + pic('wood') + '<div class="tt-card" style="padding-bottom:16px"><p class="fe" data-k="msg" style="line-height:1.5;min-height:45px">錄取、付款和上課前，<br>手機會直接提醒你。</p><div class="tt-b" data-k="bell">開啟手機通知</div></div></div></div>',
      steps: [
        [450, function (c) { c.on('goose'); c.hop(); }], [1150, function (c) { c.move('icon'); }], [2000, function (c) { c.tap('icon', function () { c.on('app'); }); }],
        [2900, function (c) { c.move('bell'); }], [3800, function (c) { c.tap('bell', function () { c.text('bell', '已開啟'); c.on('bell', 'ok'); c.html('msg', '手機通知已開啟，<br>有消息就會提醒你。'); c.hop(); }); }]] };
  }
  var INSTALL = {
    ios: { name: '放到手機桌面', end: '以後點大鵝，<br>就能報課', scenes: [
      { who: 'rat', bg: 'sky', ground: 'grass', cap: ['在 Safari ', '按「分享」'], ms: 4000,
        html: '<div class="tt-v">' + SITE + '<div class="tt-url b"><p>歡樂營報課</p><div class="tt-ico" data-k="share">' + I.share + '</div></div></div>',
        steps: [[500, function (c) { c.move('share'); }], [1500, function (c) { c.on('share', 'on'); }], [2300, function (c) { c.tap('share', c.hop); }]] },
      { who: 'ox', bg: 'sun', ground: 'red', cap: ['往下找', '「加入主畫面」'], ms: 5000,
        html: '<div class="tt-v">' + SITE + '</div><div class="tt-veil in"></div><div class="tt-v rise" data-k="sheet"><div class="tt-win"><div class="tt-roll" data-k="roll" style="padding-bottom:22px"><div class="tt-app">' + ICON + '<span>歡樂營報課</span></div>' +
          '<div class="tt-list">' + mi('拷貝') + mi('加入閱讀列表') + mi('加入書籤') + mi('在頁面中尋找') + '</div><div class="tt-list">' + mi('加入主畫面', 'add', I.add) + mi('列印') + '</div></div></div></div>',
        steps: [[200, function (c) { c.on('sheet'); }], [700, function (c) { c.move(190, 320); }], [1400, function (c) { c.press(true); c.move(190, 170); c.scroll('roll', 'end'); }], [2100, function (c) { c.press(false); }],
          [2400, function (c) { c.move('add'); }], [3300, function (c) { c.tap('add', function () { c.on('add', 'on'); c.hop(); }); }]] },
      { who: 'tiger', bg: 'grass', ground: 'grass-deep', cap: ['按右上角', '「加入」'], ms: 3800,
        html: '<div class="tt-v">' + SITE + '</div><div class="tt-veil in"></div><div class="tt-v rise in"><div class="tt-roll" style="gap:18px"><div class="tt-hd"><b style="color:var(--soft);font-size:14px">取消</b><b style="font-size:15.5px">加入主畫面</b><div class="tt-b" data-k="ok" style="padding-inline:10px">加入</div></div><div class="tt-card"><div class="tt-app">' + ICON + '<span>歡樂營</span></div></div></div></div>',
        steps: [[500, function (c) { c.move('ok'); }], [1700, function (c) { c.tap('ok', c.hop); }]] },
      home('pink', 'blue', 6000)
    ] },
    android: { name: '放到手機桌面', end: '以後點大鵝，<br>就能報課', scenes: [
      { who: 'rat', bg: 'sky', ground: 'grass', cap: ['在 Chrome ', '按右上角選單'], ms: 4600,
        html: '<div class="tt-v"><div class="tt-url"><p>歡樂營報課</p><div class="tt-ico" data-k="dots">' + I.dots + '</div></div>' + SITE + '</div><div class="tt-menu t" data-k="menu">' + mi('新分頁') + mi('書籤') + mi('加到主畫面<small>或「安裝應用程式」</small>', 'add') + mi('設定') + '</div>',
        steps: [[500, function (c) { c.move('dots'); }], [1400, function (c) { c.on('dots', 'on'); }], [2200, function (c) { c.tap('dots', function () { c.on('menu'); c.hop(); }); }]] },
      { who: 'ox', bg: 'sun', ground: 'red', cap: ['選「加到主畫面」', '再按「安裝」'], ms: 6400,
        html: '<div class="tt-v"><div class="tt-url"><p>歡樂營報課</p><div class="tt-ico on">' + I.dots + '</div></div>' + SITE + '</div><div class="tt-menu t in" data-k="menu">' + mi('新分頁') + mi('書籤') + mi('加到主畫面<small>或「安裝應用程式」</small>', 'add') + mi('設定') + '</div><div class="tt-veil" data-k="veil"></div>' +
          '<div class="tt-dlg" data-k="ask"><h3>安裝應用程式</h3><div class="tt-app">' + ICON + '<span>歡樂營</span></div><div class="tt-half"><div class="tt-b q">取消</div><div class="tt-b" data-k="ok">安裝</div></div></div>',
        steps: [[700, function (c) { c.move('add'); }], [1700, function (c) { c.tap('add', function () { c.on('menu', 'in', false); c.on('veil'); c.on('ask'); }); }],
          [3100, function (c) { c.move('ok'); }], [4200, function (c) { c.tap('ok', function () { c.text('ok', '安裝中'); c.hop(); }); }]] },
      home('pink', 'blue', 6600)
    ] },
    inapp: { name: '放到手機桌面', end: '換到瀏覽器，<br>再照步驟做', scenes: [
      { who: 'rabbit', bg: 'grass', ground: 'grass-deep', cap: ['按右下角或', '右上角的選單'], ms: 5000,
        html: '<div class="tt-v"><div class="tt-url"><p>歡樂營報課</p><div class="tt-ico" data-k="top">' + I.dots + '</div></div>' + SITE + '<div class="tt-url b"><p style="background:none"></p><div class="tt-ico" data-k="dots">' + I.dots + '</div></div></div>',
        steps: [[500, function (c) { c.on('top', 'on'); c.on('dots', 'on'); c.move('top'); }], [2100, function (c) { c.move('dots'); }], [3200, function (c) { c.tap('dots', c.hop); }]] },
      { who: 'snake', bg: 'sky', ground: 'sun', cap: ['選「用預設', '瀏覽器開啟」'], ms: 5400,
        html: '<div class="tt-v">' + SITE + '<div class="tt-url b"><p style="background:none"></p><div class="tt-ico on">' + I.dots + '</div></div></div><div class="tt-menu b in" data-k="menu">' + mi('重新整理') + mi('複製連結') + mi('用預設瀏覽器開啟', 'out') + '</div>' +
          '<div class="tt-v zoom" data-k="web"><div class="tt-url"><p>歡樂營報課</p></div>' + SITE + '</div>',
        steps: [[700, function (c) { c.move('out'); }], [2000, function (c) { c.tap('out', function () { c.hide(); c.on('web'); c.hop(); }); }]] },
      { who: 'dragon', bg: 'pink', ground: 'blue', cap: ['再按「加到', '手機桌面」'], ms: 4800,
        html: '<div class="tt-v"><div class="tt-url"><p>歡樂營報課</p></div>' + SITE + '<div class="tt-foot" style="display:block"><div class="tt-b q" data-k="put">加到手機桌面</div></div></div>',
        steps: [[700, function (c) { c.move('put'); }], [2000, function (c) { c.tap('put', function () { c.on('put', 'ok'); c.hop(); }); }]] }
    ] },
    desktop: { name: '放到手機桌面', end: '用手機打開，<br>再照步驟做', scenes: [
      { who: 'snake', bg: 'sky', ground: 'grass', cap: ['用手機', '打開這個網頁'], ms: 6000,
        html: '<div class="tt-v tt-chat"><div class="tt-bar"><span style="font-size:18px">傳給自己</span></div><div class="tt-roll" style="padding-top:20px"><div class="tt-file" data-k="link" style="justify-self:end">' + '<span style="text-decoration:underline">歡樂營報課網址</span></div></div></div><div class="tt-v zoom" data-k="web"><div class="tt-url"><p>歡樂營報課</p></div>' + SITE + '</div>',
        steps: [[500, function (c) { c.on('link'); }], [1400, function (c) { c.move('link'); }], [2500, function (c) { c.tap('link', function () { c.on('web'); c.hide(); c.hop(); }); }]] }
    ] }
  };

  /* ---------- 播放器 ---------- */
  var D = null, U = {}, S = null; // D 對話框、U 介面元件、S 目前播放狀態
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
  function btn(cls, html, fn) { var b = el('button', cls, html); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  function build() {
    if (D) return;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    D = el('dialog', 'tt'); D.setAttribute('aria-labelledby', 'ttName');
    var box = el('div', 'tt-in'), top = el('div', 'tt-top');
    U.name = el('h2', 'tt-name'); U.name.id = 'ttName';
    U.dots = el('div', 'tt-dots'); U.dots.setAttribute('role', 'group'); U.dots.setAttribute('aria-label', '選一個步驟');
    U.x = btn('tt-x', '', function () { finish(S.over ? 'finish' : 'skip'); });
    top.append(U.name, U.dots, U.x);
    U.stage = el('div', 'tt-stage'); U.stage.setAttribute('aria-hidden', 'true');
    U.ctl = el('div', 'tt-ctl');
    U.prev = btn('', I.prev + '<span>上一步</span>', function () { jump(S.i - 1); });
    U.play = btn('main', '', function () { if (S.over) jump(0); else if (S.playing) pause(); else play(); });
    U.next = btn('', '', function () { if (last()) finish('finish'); else jump(S.i + 1); });
    U.ctl.append(U.prev, U.play, U.next);
    U.live = el('p', 'tt-sr'); U.live.setAttribute('role', 'status'); U.live.setAttribute('aria-live', 'polite');
    box.append(el('div', 'tt-sun'), el('div', 'tt-ground'), top, U.stage, U.ctl, U.live); D.append(box); document.body.appendChild(D);

    D.addEventListener('cancel', function (e) { e.preventDefault(); if (S) finish(S.over ? 'finish' : 'skip'); });
    D.addEventListener('close', function () { if (S && !D.open) finish('skip'); }); // 被頁面關掉時也收尾；事件會晚到，馬上重開時不能誤停新的一輪
    D.addEventListener('pointerdown', function () { tabbed = false; });
    D.addEventListener('keydown', keys); D.addEventListener('keyup', function (e) { if (S && spaceIsOurs(e)) e.preventDefault(); });
    document.addEventListener('visibilitychange', function () { if (document.hidden && S && S.playing) pause(); });
    if (window.ResizeObserver) new ResizeObserver(fit).observe(U.stage);
    addEventListener('resize', fit);
  }
  function last() { return S.i === S.scenes.length - 1; }
  // 用 Tab 走到某顆按鈕時，空白鍵照慣例按那顆；其他情況是播放／暫停
  var tabbed = false;
  function spaceIsOurs(e) { return e.key === ' ' && !S.still && !(tabbed && e.target.closest('button')); }
  function keys(e) {
    if (!S || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Tab') tabbed = true;
    else if (e.key === 'ArrowRight') { e.preventDefault(); if (!last()) jump(S.i + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); if (S.i > 0) jump(S.i - 1); }
    else if (spaceIsOurs(e)) { e.preventDefault(); if (!e.repeat) U.play.click(); }
  }

  // 收尾：先關視窗、停時鐘，再通知頁面，這樣 onDone 裡可以直接開別的視窗
  function finish(why) {
    if (!S) return;
    var cb = S.onDone; stop(); if (D.open) D.close();
    if (typeof cb === 'function') cb(why);
  }
  function device() {
    var ua = navigator.userAgent;
    if (/Line\/|FBAN|FBAV|Instagram/i.test(ua)) return 'inapp';
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
    return /Android/i.test(ua) ? 'android' : 'desktop';
  }

  function open(kind, opt) {
    opt = opt || {};
    var show = kind === 'install' ? INSTALL[opt.device] || INSTALL[device()] : SHOWS[kind] || SHOWS.parent;
    if (S) finish('skip');
    build(); ['logo.png', 'icons/app-192.png'].forEach(function (u) { new Image().src = u; }); tabbed = false;
    S = { scenes: show.scenes, end: show.end, onDone: opt.onDone, i: 0, t: 0, ran: 0, tweens: [], fresh: [], playing: false, over: false, raf: 0, last: 0,
      still: matchMedia('(prefers-reduced-motion:reduce)').matches };
    U.name.textContent = show.name;
    D.classList.toggle('still', S.still); D.classList.toggle('many', show.scenes.length > 5); // 320px 放不下 6 個點＋「我知道了」
    U.dots.replaceChildren.apply(U.dots, show.scenes.map(function (s, i) {
      var b = btn('tt-dot', '<i><b></b></i>', function () { jump(i); });
      b.setAttribute('aria-label', '第 ' + (i + 1) + ' 步：' + s.cap.join('')); return b;
    }));
    if (!D.open) D.showModal();
    jump(0);
    (S.still ? U.next : U.play).focus({ preventScroll: true });
    return D;
  }
  function stop() {
    if (!S) return;
    cancelAnimationFrame(S.raf); S = null;
    U.stage.replaceChildren(); U.live.textContent = '';
  }

  function jump(i) {
    if (!S || i < 0 || i >= S.scenes.length) return;
    var s = S.scenes[i];
    cancelAnimationFrame(S.raf);
    S.i = i; S.t = 0; S.ran = 0; S.tweens = []; S.fresh = []; S.over = false; S.pt = [200, 430];
    D.style.setProperty('--tbg', 'var(--' + s.bg + ')'); D.style.setProperty('--tground', 'var(--' + s.ground + ')');
    // 整幕從頭重建
    var host = el('div', 'tt-host' + (i % 2 ? ' r' : '')), an = el('div', 'an'), box = el('div', 'tt-case');
    S.zoo = Zoo.el(s.who); an.append(S.zoo);
    host.append(an, el('p', 'tt-cap', s.cap.map(function (x) { return '<span>' + x + '</span>'; }).join('<wbr>')));
    U.host = host; U.pbox = el('div', 'tt-pbox'); U.ph = el('div', 'tt-ph');
    U.scr = el('div', 'tt-scr', s.html); box.append(U.scr);
    U.hand = el('div', 'tt-hand', I.hand); U.hand.style.transform = 'translate(200px,430px)';
    U.ph.append(box, U.hand); U.pbox.append(U.ph);
    U.stage.replaceChildren(host, U.pbox);
    fit();
    U.live.textContent = '第 ' + (i + 1) + ' 步，共 ' + S.scenes.length + ' 步：' + s.cap.join('');
    if (S.still) { while (S.ran < s.steps.length) s.steps[S.ran++][1](C); S.t = s.ms; S.over = last(); paint(); }
    else play();
  }
  // 手機畫面等比縮放，永遠塞得進舞台
  function fit() {
    if (!S || !U.pbox || !U.pbox.isConnected) return;
    var w = U.stage.clientWidth, side = getComputedStyle(U.host).position === 'absolute';
    var h = U.stage.clientHeight - 18 - (side ? 0 : U.host.offsetHeight);
    U.stage.style.setProperty('--k', Math.max(.3, Math.min(1.55, h / PH, (side ? w - 340 : w - 40) / PW)).toFixed(4));
  }

  function anims(what) { // 進行中的 CSS 動畫與轉場一起停、一起走
    if (U.stage.getAnimations) U.stage.getAnimations({ subtree: true }).forEach(function (a) { if (a.playState === (what === 'pause' ? 'running' : 'paused')) a[what](); });
  }
  function play() {
    if (!S || S.still) return;
    anims('play'); S.playing = true; S.last = 0;
    cancelAnimationFrame(S.raf); S.raf = requestAnimationFrame(tick); paint();
  }
  function pause() { if (!S) return; S.playing = false; cancelAnimationFrame(S.raf); anims('pause'); paint(); }
  function tick(now) {
    if (!S || !S.playing) return;
    S.t += S.last ? Math.min(now - S.last, 100) : 0; S.last = now;
    var s = S.scenes[S.i];
    while (S.ran < s.steps.length && s.steps[S.ran][0] <= S.t) s.steps[S.ran++][1](C);
    S.tweens = S.tweens.filter(function (w) { var p = clamp((S.t - w.at) / w.ms); w.fn(p); return p < 1; });
    S.tweens = S.tweens.concat(S.fresh); S.fresh = [];
    if (S.t >= s.ms) {
      if (!last()) return jump(S.i + 1);
      S.over = true; S.playing = false; C.hide();
      U.scr.append(el('div', 'tt-end', '<img src="logo.png" alt="" width="720" height="688"><p>' + S.end + '</p>'));
      C.hop(); paint(); return;
    }
    bar(); S.raf = requestAnimationFrame(tick);
  }
  function bar() { U.dots.children[S.i].firstChild.firstChild.style.setProperty('--p', clamp(S.t / S.scenes[S.i].ms).toFixed(3)); }
  function paint() {
    [].forEach.call(U.dots.children, function (b, i) {
      if (i === S.i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      b.firstChild.firstChild.style.setProperty('--p', i < S.i ? 1 : 0);
    });
    bar();
    var lost = S.i === 0 && document.activeElement === U.prev;
    U.prev.disabled = S.i === 0;
    label(U.play, S.over ? I.again : S.playing ? I.pause : I.play, S.over ? '再看一次' : S.playing ? '暫停' : '播放', '');
    label(U.x, '', S.over ? '我知道了' : '略過', ''); D.classList.toggle('over', S.over);
    label(U.next, '', last() ? '我知道了' : '下一步', last() ? '' : I.next);
    // 減少動態：沒有播放鍵，看到最後一步才出現「再看一次」
    U.play.hidden = S.still && !S.over; U.ctl.classList.toggle('two', U.play.hidden); U.next.classList.toggle('main', U.play.hidden);
    if (lost) (U.play.hidden ? U.next : U.play).focus({ preventScroll: true });
  }
  function label(b, before, text, after) { if (b.dataset.t === text) return; b.dataset.t = text; b.innerHTML = before + '<span>' + text + '</span>' + after; }

  /* ---------- 幕裡用的動作 ---------- */
  function tween(ms, fn) { if (S.still) fn(1); else S.fresh.push({ at: S.t, ms: ms, fn: fn }); }
  var C = {
    q: function (k) { return U.scr.querySelector(k.charAt(0) === '[' ? k : '[data-k="' + k + '"]'); },
    on: function (k, c, v) { C.q(k).classList.toggle(c || 'in', v !== false); },
    text: function (k, t) { C.q(k).textContent = t; },
    html: function (k, t) { C.q(k).innerHTML = t; },
    move: function (k, fx, fy) { // 給元件名就移到它正中央（換算成手機設計尺寸）
      var p = [k, fx];
      if (typeof k !== 'number') {
        var a = C.q(k).getBoundingClientRect(), b = U.scr.getBoundingClientRect(), z = (PW - 16) / b.width;
        p = [(a.left + a.width * (fx || .5) - b.left) * z + 8, (a.top + a.height * (fy || .5) - b.top) * z + 8];
      }
      S.pt = p; U.hand.classList.add('on'); U.hand.style.transform = 'translate(' + p[0] + 'px,' + p[1] + 'px)';
    },
    hide: function () { U.hand.classList.remove('on'); },
    press: function (v) { U.hand.classList.toggle('down', v); },
    tap: function (k, then) {
      var t = C.q(k), r = el('div', 'tt-ring');
      r.style.left = S.pt[0] + 'px'; r.style.top = S.pt[1] + 'px'; U.ph.append(r);
      t.classList.add('down'); C.press(true);
      tween(170, function (p) { if (p < 1) return; t.classList.remove('down'); C.press(false); if (then) then(); });
      tween(520, function (p) { if (p === 1) r.remove(); });
    },
    scroll: function (k, y) { var r = C.q(k); if (y === 'end') y = Math.max(0, r.scrollHeight - r.parentNode.clientHeight); r.style.transform = 'translateY(' + -y + 'px)'; },
    type: function (k, s, ms) {
      var t = C.q(k), i = C.q('[data-i="' + k + '"]'); i.classList.add('hot');
      tween(ms, function (p) { t.textContent = s.slice(0, Math.round(p * s.length)); if (p === 1) i.classList.remove('hot'); });
    },
    count: function (k, a, b, ms) { var t = C.q(k); tween(ms, function (p) { t.textContent = Math.round(a + (b - a) * (1 - (1 - p) * (1 - p))).toLocaleString('en-US'); }); },
    hop: function () { var z = S.zoo; z.classList.remove('hop'); void z.offsetWidth; z.classList.add('hop'); },
    confetti: function () {
      var col = ['red', 'blue', 'sun', 'grass', 'pink'];
      for (var i = 0; i < 26; i++) {
        var p = el('i', 'tt-conf go'), a = i * 2.4, r = 70 + (i * 37) % 75;
        p.style.cssText = 'background:var(--' + col[i % 5] + ');--x:' + Math.round(Math.cos(a) * r) + 'px;--y:' + Math.round(Math.sin(a) * r * .8 + 60) + 'px;--a:' + (i * 71) % 540 + 'deg';
        U.scr.append(p);
      }
    }
  };
  return { open: open };
})();
