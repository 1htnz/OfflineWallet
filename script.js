(() => {
    // DOM
    const patternWrap = document.getElementById('patternWrap');
    const canvas = document.getElementById('lineCanvas');
    const ctx = canvas.getContext('2d', { alpha: true });
    const dashboard = document.getElementById('dashboard');
    const btcAmountEl = document.getElementById('btcAmount');
    const usdAmountEl = document.getElementById('usdAmount');
    const qrCanvas = document.getElementById('qrCanvas');
    const addrText = document.getElementById('addrText');
    const txList = document.getElementById('txList');
    const copyBtn = document.getElementById('copyAddr');
    const lastOpen = document.getElementById('lastOpen');
  
    // PATTERN config
    const PATTERN = ['13', '9', '5', '1', '2', '3', '4', '8', '12', '16'];
    const GRID_SIZE = 4;
  
    // layout / sizes
    let BOX = 320, DOT_SIZE = 64, DOT_RADIUS = 32, SPACING = 80;
  
    // wallet
    const WALLET = {
      address: 'bc1qz92qxgx2mnj9hn5edvurgaf4v0pdj6sr49ppae',
      btc: 2.4,
      txs: [
        {id:'b1a4...b2d4', amt:+0.0012, when: '-2h', note:'Received'},
        {id:'e9f1...a6c3', amt:+0.0025, when: '-1d', note:'Received'},
        {id:'c3b7...d9a1', amt:+0.0100, when: '-4d', note:'Received'},
        {id:'f0a2...b6c8', amt:-0.0050, when: '-6d', note:'Sent'},
        {id:'z1a6...v3w4', amt:-0.3000, when: '-12d', note:'Sent'},
        {id:'a9z4...u4u9', amt:+0.3000, when: '-16d', note:'Received'}
      ]
    };
  
    // state
    let dots = [], inputPattern = [], drawing = false, latestPrice = 0, microTimer = null;
  
    // --- Canvas / dots ---
    function setupSizes() {
      const rect = patternWrap.getBoundingClientRect();
      BOX = Math.max(200, Math.min(rect.width, rect.height));
      DOT_SIZE = Math.round(Math.max(40, Math.min(80, BOX * 0.195)));
      DOT_RADIUS = DOT_SIZE / 2;
      SPACING = (BOX - DOT_SIZE) / (GRID_SIZE - 1);
      patternWrap.style.setProperty('--dot-size', DOT_SIZE + 'px');
  
      const dpr = Math.max(1, window.devicePixelRatio || 1);
      canvas.width = BOX * dpr;
      canvas.height = BOX * dpr;
      canvas.style.width = BOX + 'px';
      canvas.style.height = BOX + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }
  
    function placeDots() {
      patternWrap.querySelectorAll('.dot').forEach(n => n.remove());
      dots = [];
      let id = 1;
      for (let r=0; r<GRID_SIZE; r++) {
        for (let c=0; c<GRID_SIZE; c++) {
          const el = document.createElement('div');
          el.className = 'dot';
          el.dataset.id = String(id);
          const left = Math.round(c * SPACING);
          const top = Math.round(r * SPACING);
          el.style.left = left + 'px';
          el.style.top = top + 'px';
          patternWrap.appendChild(el);
          dots.push(el);
          id++;
        }
      }
    }
  
    function getDotAtPointer(clientX, clientY) {
      return dots.find(dot => {
        const rect = dot.getBoundingClientRect();
        return clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
      });
    }
  
    function drawLines() {
      ctx.clearRect(0, 0, BOX, BOX);
      if (inputPattern.length < 2) return;
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = Math.max(3, BOX * 0.012);
      ctx.beginPath();
      inputPattern.forEach((id, i) => {
        const idx = Number(id)-1;
        const cx = (parseFloat(dots[idx].style.left)||0)+DOT_RADIUS;
        const cy = (parseFloat(dots[idx].style.top)||0)+DOT_RADIUS;
        if (i===0) ctx.moveTo(cx,cy); else ctx.lineTo(cx,cy);
      });
      ctx.stroke();
    }
  
    // --- Unlock animation ---
    function animateUnlockThenShow() {
      const dashLen = 600;
      ctx.setLineDash([dashLen]);
      let offset = dashLen;
      const tick = () => {
        ctx.clearRect(0, 0, BOX, BOX);
        ctx.strokeStyle = 'rgba(255,255,255,0.98)';
        ctx.lineWidth = Math.max(3, BOX*0.012);
        ctx.beginPath();
        inputPattern.forEach((id,i)=>{
          const idx = Number(id)-1;
          const cx = (parseFloat(dots[idx].style.left)||0)+DOT_RADIUS;
          const cy = (parseFloat(dots[idx].style.top)||0)+DOT_RADIUS;
          if(i===0) ctx.moveTo(cx,cy); else ctx.lineTo(cx,cy);
        });
        ctx.stroke();
        ctx.lineDashOffset = offset;
        offset -= 16;
        if(offset<=0){
          ctx.setLineDash([]);
          dots.forEach(d=>d.classList.add('active'));
          setTimeout(()=>{
            const lockPanel=document.getElementById('lockPanel');
            lockPanel.style.transition='transform 240ms ease, opacity 240ms ease';
            lockPanel.style.transform='scale(.96)';
            lockPanel.style.opacity='0';
            setTimeout(()=>{ lockPanel.style.display='none'; revealDashboard(); }, 200);
          },120);
        } else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  
    // --- Reveal dashboard ---
    async function revealDashboard() {
      // Ensure we have a price before showing USD
      await fetchLatestPrice();
      dashboard.classList.add('show');
      animateNumber(btcAmountEl, 0, WALLET.btc, 800, v=>v.toFixed(4)+' BTC');
      const usdValue = WALLET.btc * latestPrice;
      usdAmountEl.textContent = `≈ $${Math.round(usdValue).toLocaleString()}`;
      addrText.textContent = WALLET.address;
      drawFakeQR(WALLET.address);
      populateTxs();
      lastOpen.textContent = new Date().toLocaleString();
    }
  
    function animateNumber(el, from, to, duration, formatFn=v=>v.toFixed(4)) {
      const start = performance.now();
      const step = now => {
        const t = Math.min(1,(now-start)/duration);
        const val = from + (to-from)*easeOutCubic(t);
        el.textContent = formatFn(val);
        if(t<1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
    function easeOutCubic(t){return 1-Math.pow(1-t,3);}
  
    // --- Fake QR ---
    function drawFakeQR(address) {
      const c = qrCanvas;
      const g = c.getContext('2d');
      g.clearRect(0,0,c.width,c.height);
      g.fillStyle='#fff';
      const s=14;
      g.fillRect(6,6,s,s);
      g.fillRect(c.width-6-s,6,s,s);
      g.fillRect(6,c.height-6-s,s,s);
      for(let i=0;i<20;i++){
        const rx=Math.floor(Math.random()*8)*12+28;
        const ry=Math.floor(Math.random()*8)*12+28;
        g.fillRect(rx%(c.width-24),ry%(c.height-24),6,6);
      }
      g.fillStyle='#000';
      g.font='9px '+(getComputedStyle(document.body).fontFamily||'Arial');
      g.fillText(address.slice(0,10),6,c.height-8);
    }
  
    function populateTxs() {
      txList.innerHTML='';
      WALLET.txs.forEach(tx=>{
        const li=document.createElement('li');
        const left=document.createElement('div');
        left.innerHTML=`<div>${tx.note}</div><div class="tx-meta">${tx.when} • ${tx.id}</div>`;
        const right=document.createElement('div');
        right.style.textAlign='right';
        right.innerHTML=`<div style="font-family:var(--mono);">${tx.amt>0?'+':''}${tx.amt.toFixed(4)} BTC</div><div class="tx-meta">${tx.amt>0?'Confirmed':'Confirmed'}</div>`;
        li.appendChild(left); li.appendChild(right);
        txList.appendChild(li);
      });
    }
  
    copyBtn.addEventListener('click',()=>{
      navigator.clipboard?.writeText(WALLET.address).then(()=>{
        copyBtn.textContent='Copied';
        setTimeout(()=>copyBtn.textContent='Copy Address',1200);
      }).catch(()=>{
        copyBtn.textContent='Fail';
        setTimeout(()=>copyBtn.textContent='Copy Address',1200);
      });
    });
  
    // --- Pointer events ---
    function onPointerStart(e){drawing=true; inputPattern=[]; dots.forEach(d=>d.classList.remove('active')); onPointerMove(e);}
    function onPointerMove(e){
      if(!drawing) return;
      const p = e.touches ? {x:e.touches[0].clientX, y:e.touches[0].clientY} : {x:e.clientX, y:e.clientY};
      const hit=getDotAtPointer(p.x,p.y);
      if(hit && !inputPattern.includes(hit.dataset.id)){hit.classList.add('active'); inputPattern.push(hit.dataset.id); drawLines();}
    }
    function onPointerEnd(){
      if(!drawing) return;
      drawing=false;
      if(inputPattern.join(',')===PATTERN.join(',')) animateUnlockThenShow();
      else { flashWrong(); setTimeout(()=>{ inputPattern=[]; dots.forEach(d=>d.classList.remove('active')); ctx.clearRect(0,0,BOX,BOX); },380);}
    }
    function flashWrong(){ const panel=document.getElementById('lockPanel'); panel.style.transition='transform 120ms ease'; panel.style.transform='translateX(-8px)'; setTimeout(()=>panel.style.transform='translateX(8px)',120); setTimeout(()=>panel.style.transform='none',240); }
  
    // --- Price handling ---
    function handleNewPrice(price){
      latestPrice = Number(price);
    }
  
    const COINBASE_WS='wss://ws-feed.pro.coinbase.com';
    const ws=new WebSocket(COINBASE_WS);
    ws.addEventListener('open',()=>{ ws.send(JSON.stringify({type:"subscribe", product_ids:["BTC-USD"], channels:["ticker"]})); });
    ws.addEventListener('message',e=>{
      const msg=JSON.parse(e.data);
      if(msg.type==='ticker' && msg.product_id==='BTC-USD' && msg.price) handleNewPrice(Number(msg.price));
    });
  
    async function fetchLatestPrice(){
      if(latestPrice>0) return latestPrice;
      try{
        const res=await fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd');
        const data=await res.json();
        if(data.bitcoin && data.bitcoin.usd){ latestPrice=data.bitcoin.usd; }
      } catch(e){ console.warn('CoinGecko fetch failed',e); }
      return latestPrice;
    }
  
    function startMicroTicker(){
      if(microTimer) clearInterval(microTimer);
      microTimer=setInterval(()=>{
        const pct=(Math.random()-0.04)*0.0016;
        const btcJitter=WALLET.btc + (Math.random()-0.04)*0.0016;
        const usdValue=btcJitter*latestPrice*(1+pct);
        animateNumber(btcAmountEl, parseNumberFromText(btcAmountEl.textContent)||btcJitter, btcJitter,700,v=>v.toFixed(4)+' BTC');
        animateNumber(usdAmountEl, parseNumberFromText(usdAmountEl.textContent)||usdValue, usdValue,700,v=>`≈ $${Math.round(v).toLocaleString()}`);
      },1000);
    }
  
    function parseNumberFromText(text){return Number((text||'').replace(/[^\d.-]/g,''))||0;}
  
    function wireEvents(){
      patternWrap.addEventListener('mousedown', onPointerStart);
      window.addEventListener('mousemove', onPointerMove);
      window.addEventListener('mouseup', onPointerEnd);
      patternWrap.addEventListener('touchstart', onPointerStart,{passive:true});
      window.addEventListener('touchmove', onPointerMove,{passive:true});
      window.addEventListener('touchend', onPointerEnd);
      window.addEventListener('resize', rebuildUI);
    }
  
    function rebuildUI(){
      setupSizes();
      placeDots();
      inputPattern=[];
      dots.forEach(d=>d.classList.remove('active'));
      ctx.clearRect(0,0,BOX,BOX);
    }
  
    async function init(){
      setupSizes();
      placeDots();
      wireEvents();
      btcAmountEl.textContent='0.0000 BTC';
      usdAmountEl.textContent='—';
      addrText.textContent=WALLET.address;
      drawFakeQR(WALLET.address);
      populateTxs();
      lastOpen.textContent='Never';
      await fetchLatestPrice();
      startMicroTicker();
    }
  
    init();
  })();  