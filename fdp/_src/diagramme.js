// Canvas-Diagramme der Prognoseseiten

export function drawNormal(canvas, mu, sig){
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = w*dpr; canvas.height = h*dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0,0,w,h);

  const xMin = 0, xMax = 10;
  const toX = v => (v - xMin)/(xMax-xMin) * (w - 40) + 30;

  // compute max density
  const pdf = x => Math.exp(-0.5*((x-mu)/sig)**2)/(sig*Math.sqrt(2*Math.PI));
  let maxP = 0;
  for (let i=0;i<=200;i++){
    const x = xMin + (xMax-xMin)*i/200;
    maxP = Math.max(maxP, pdf(x));
  }
  const toY = v => h - 30 - (v/maxP)*(h-50);

  // grid x
  ctx.strokeStyle = '#1e1e1e'; ctx.lineWidth = 1;
  ctx.fillStyle = '#666'; ctx.font = '11px -apple-system, sans-serif';
  for (let g=0; g<=10; g+=2){
    const gx = toX(g);
    ctx.beginPath(); ctx.moveTo(gx, 10); ctx.lineTo(gx, h-30); ctx.stroke();
    ctx.fillText(g + ' %', gx-10, h-14);
  }

  // Shaded good region ≥ 5
  ctx.beginPath();
  ctx.moveTo(toX(5), h-30);
  for (let i=0;i<=200;i++){
    const x = 5 + i/200 * (xMax-5);
    ctx.lineTo(toX(x), toY(pdf(x)));
  }
  ctx.lineTo(toX(xMax), h-30);
  ctx.closePath();
  ctx.fillStyle = 'rgba(129,199,132,0.25)';
  ctx.fill();

  // Shaded bad region < 5
  ctx.beginPath();
  ctx.moveTo(toX(xMin), h-30);
  for (let i=0;i<=200;i++){
    const x = xMin + i/200 * (5-xMin);
    ctx.lineTo(toX(x), toY(pdf(x)));
  }
  ctx.lineTo(toX(5), h-30);
  ctx.closePath();
  ctx.fillStyle = 'rgba(229,115,115,0.18)';
  ctx.fill();

  // curve
  ctx.beginPath();
  for (let i=0;i<=400;i++){
    const x = xMin + (xMax-xMin)*i/400;
    const y = toY(pdf(x));
    if (i===0) ctx.moveTo(toX(x), y); else ctx.lineTo(toX(x), y);
  }
  ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = 1.8;
  ctx.stroke();

  // 5% line
  ctx.beginPath();
  ctx.moveTo(toX(5), 10); ctx.lineTo(toX(5), h-30);
  ctx.strokeStyle = '#FFED00'; ctx.lineWidth = 1.5;
  ctx.setLineDash([4,4]); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#FFED00';
  ctx.fillText('5 %-Hürde', toX(5)+6, 24);

  // mu line
  ctx.beginPath();
  ctx.moveTo(toX(mu), toY(pdf(mu))); ctx.lineTo(toX(mu), h-30);
  ctx.strokeStyle = '#888'; ctx.lineWidth = 1;
  ctx.setLineDash([2,3]); ctx.stroke(); ctx.setLineDash([]);
}

export function drawHistogram(canvas, samples){
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = w*dpr; canvas.height = h*dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0,0,w,h);

  const xMin = 0, xMax = 14;
  const bins = 70;
  const counts = new Int32Array(bins);
  const bw = (xMax-xMin)/bins;
  for (const v of samples){
    if (v < xMin || v >= xMax) continue;
    counts[Math.floor((v-xMin)/bw)]++;
  }
  let maxC = 0;
  for (const c of counts) if (c>maxC) maxC = c;

  const toX = v => (v - xMin)/(xMax-xMin) * (w - 40) + 30;
  const toY = c => h - 30 - (c/maxC)*(h-50);

  // x gridlines
  ctx.fillStyle = '#666'; ctx.font = '11px -apple-system, sans-serif';
  ctx.strokeStyle = '#1e1e1e'; ctx.lineWidth = 1;
  for (let g=0;g<=xMax; g+=2){
    const gx = toX(g);
    ctx.beginPath(); ctx.moveTo(gx, 10); ctx.lineTo(gx, h-30); ctx.stroke();
    ctx.fillText(g + ' %', gx-10, h-14);
  }

  // Bars
  for (let i=0;i<bins;i++){
    const x0 = toX(xMin + i*bw);
    const x1 = toX(xMin + (i+1)*bw);
    const y0 = toY(counts[i]);
    const centerV = xMin + (i+0.5)*bw;
    ctx.fillStyle = centerV >= 5 ? '#81c784' : '#4a4a4a';
    ctx.fillRect(x0+0.5, y0, (x1-x0)-1, (h-30) - y0);
  }

  // 5% line
  ctx.beginPath();
  ctx.moveTo(toX(5), 10); ctx.lineTo(toX(5), h-30);
  ctx.strokeStyle = '#FFED00'; ctx.lineWidth = 1.5;
  ctx.setLineDash([4,4]); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#FFED00';
  ctx.fillText('5 %-Hürde', toX(5)+6, 24);
}

export function drawStimSeries(canvas, series, mean, std, current){
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = w*dpr; canvas.height = h*dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0,0,w,h);

  const vals = series.map(r => r[1]);
  const vMin = 1, vMax = 6;
  const padL = 24, padR = 8, padT = 6, padB = 16;
  const toX = i => padL + (i/(vals.length-1)) * (w - padL - padR);
  const toY = v => padT + (1 - (v - vMin)/(vMax - vMin)) * (h - padT - padB);

  // Baseline band (mean ± std)
  ctx.fillStyle = 'rgba(255,237,0,0.07)';
  ctx.fillRect(padL, toY(mean+std), w-padL-padR, toY(mean-std)-toY(mean+std));

  // Mean line
  ctx.beginPath();
  ctx.moveTo(padL, toY(mean)); ctx.lineTo(w-padR, toY(mean));
  ctx.strokeStyle = 'rgba(255,237,0,0.45)'; ctx.lineWidth = 1;
  ctx.setLineDash([3,3]); ctx.stroke(); ctx.setLineDash([]);

  // 5% hurdle
  ctx.beginPath();
  ctx.moveTo(padL, toY(5)); ctx.lineTo(w-padR, toY(5));
  ctx.strokeStyle = 'rgba(129,199,132,0.5)'; ctx.lineWidth = 1;
  ctx.setLineDash([2,4]); ctx.stroke(); ctx.setLineDash([]);

  // Time series polyline
  ctx.beginPath();
  for (let i=0; i<vals.length; i++){
    const x = toX(i), y = toY(vals[i]);
    if (i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
  }
  ctx.strokeStyle = '#ddd'; ctx.lineWidth = 1.2; ctx.stroke();

  // Points
  ctx.fillStyle = '#ddd';
  for (let i=0; i<vals.length; i++){
    ctx.beginPath(); ctx.arc(toX(i), toY(vals[i]), 1.5, 0, 2*Math.PI); ctx.fill();
  }

  // Current slider value as horizontal yellow line
  ctx.beginPath();
  ctx.moveTo(padL, toY(current)); ctx.lineTo(w-padR, toY(current));
  ctx.strokeStyle = '#FFED00'; ctx.lineWidth = 1.5; ctx.stroke();

  // Axis labels
  ctx.fillStyle = '#888'; ctx.font = '10px -apple-system, sans-serif';
  [2,3,4,5].forEach(y => ctx.fillText(y + '%', 2, toY(y)+3));
  ctx.fillText(series[0][0].slice(0,7), padL, h-3);
  ctx.textAlign = 'right';
  ctx.fillText(series[series.length-1][0].slice(0,7), w-padR, h-3);
  ctx.textAlign = 'left';
}

export function drawPaths(canvas, paths, mu0, nDays){
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = w*dpr; canvas.height = h*dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0,0,w,h);

  const yMin = 0, yMax = 10;
  const toX = t => 30 + (t/nDays) * (w - 40);
  const toY = v => h - 30 - ((v - yMin)/(yMax - yMin)) * (h - 50);

  // Grid
  ctx.strokeStyle = '#1e1e1e'; ctx.lineWidth = 1;
  ctx.fillStyle = '#666'; ctx.font = '11px -apple-system, sans-serif';
  for (let g=0; g<=10; g+=2){
    const gy = toY(g);
    ctx.beginPath(); ctx.moveTo(30, gy); ctx.lineTo(w-10, gy); ctx.stroke();
    ctx.fillText(g + ' %', 2, gy+4);
  }
  // X labels (days)
  ctx.fillText('heute', 30, h-14);
  ctx.fillText('Wahltag', w-55, h-14);

  // 5% hurdle
  ctx.beginPath();
  ctx.moveTo(30, toY(5)); ctx.lineTo(w-10, toY(5));
  ctx.strokeStyle = '#FFED00'; ctx.lineWidth = 1.5;
  ctx.setLineDash([4,4]); ctx.stroke(); ctx.setLineDash([]);

  // Start value line
  ctx.beginPath();
  ctx.moveTo(30, toY(mu0)); ctx.lineTo(w-10, toY(mu0));
  ctx.strokeStyle = '#444'; ctx.lineWidth = 1;
  ctx.setLineDash([2,3]); ctx.stroke(); ctx.setLineDash([]);

  // Paths
  for (let i=0; i<paths.length; i++){
    const path = paths[i];
    const finalVal = path[path.length-1];
    ctx.strokeStyle = finalVal >= 5 ? 'rgba(129,199,132,0.55)' : 'rgba(180,180,180,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let d=0; d<path.length; d++){
      const x = toX(d/(path.length-1)*nDays), y = toY(path[d]);
      if (d===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
    }
    ctx.stroke();
  }
}
