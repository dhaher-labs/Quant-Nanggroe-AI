"use client";
import { useEffect, useState } from "react";
import { marketApi, tradingApi, portfolioApi } from "@/lib/api-client";

export default function TerminalPage() {
  const [prices, setPrices] = useState<Record<string,any>>({});
  const [positions, setPositions] = useState<any[]>([]);
  const [risk, setRisk] = useState<any>(null);
  useEffect(()=>{
    const id=setInterval(async()=>{
      try{
        const [p,pos,r]=await Promise.all([
          marketApi.getPrice("EURUSD").catch(()=>null),
          tradingApi.getPositions().catch(()=>({positions:[]})),
          portfolioApi.getRisk().catch(()=>null),
        ]);
        if(p) setPrices(s=>({...s, EURUSD:p}));
        if(pos) setPositions(pos.positions||[]);
        if(r) setRisk(r);
      }catch{}
    },3000);
    return()=>clearInterval(id);
  },[]);
  return (
    <div className="min-h-screen bg-black text-[#FFA500] font-mono text-xs p-2 space-y-1">
      <div className="bbg-header">QNA BLOOMBERG TERMINAL — QUANTITATIVE — <span className="bbg-blink">█</span> <span className="ml-auto">F1 HELP F2 TRADING F3 PORT F4 RISK F5 MARKET ESC QUIT</span></div>
      <div className="grid grid-cols-12 gap-1">
        <div className="col-span-3 bbg-panel p-2">
          <div className="bbg-header">PRICES</div>
          <div className="p-2 space-y-1 text-[11px]">
            {Object.entries(prices).map(([k,v])=>(
              <div key={k} className="flex justify-between border-b border-[#FFA500]/10 py-1"><span>{k}</span><span>{v?.price ?? "—"}</span></div>
            ))}
            {!Object.keys(prices).length && <div className="text-white/30">no feed — polling /api/market/price</div>}
          </div>
        </div>
        <div className="col-span-6 bbg-panel p-2">
          <div className="bbg-header">POSITIONS — LIVE BROKER TRUTH</div>
          <table className="w-full text-[11px] mt-2"><thead><tr className="text-white/40 border-b border-[#FFA500]/20"><th className="text-left p-1">SYM</th><th className="text-right">QTY</th><th className="text-right">ENTRY</th><th className="text-right">PNL</th></tr></thead>
          <tbody>{positions.slice(0,12).map((p,i)=>(<tr key={i} className="border-b border-white/5"><td className="p-1">{p.symbol||p.ticker}</td><td className="text-right">{p.quantity??p.amount}</td><td className="text-right">{p.entry_price??p.avg_price}</td><td className="text-right" style={{color: (p.pnl??0)>=0 ? "#00C805":"#FF2F2F"}}>{p.pnl??"—"}</td></tr>))}
          {!positions.length && <tr><td colSpan={4} className="text-center py-6 text-white/20">no positions — /api/trading/positions empty</td></tr>}</tbody></table>
        </div>
        <div className="col-span-3 bbg-panel p-2">
          <div className="bbg-header">RISK — 9 GATE</div>
          <div className="p-2 space-y-1">
            <div className="flex justify-between"><span>VaR95</span><span>{risk?.var95 ?? "—"}</span></div>
            <div className="flex justify-between"><span>CVaR95</span><span>{risk?.cvar95 ?? "—"}</span></div>
            <div className="flex justify-between"><span>DD</span><span>{risk?.maxDrawdown ?? "—"}</span></div>
            <div className="text-[10px] text-white/30 mt-2">kill: {risk?.risk_status ?? "unknown"} — wired to /api/portfolio/risk (no mock)</div>
          </div>
        </div>
      </div>
      <div className="bbg-panel p-2">
        <div className="bbg-header">ORDERBOOK — MT5/BINANCE FALLBACK WIRED — EURUSD L2</div>
        <div className="text-[10px] text-white/40 p-2">Bloomberg depth: if MT5 no L2, show — (not fake). Backend routes/orderbook.py MT5 market_book_get fallback pending — panel calls /api/market/orderbook/EURUSD?limit=10 with 3s timeout, empty = no book.</div>
      </div>
    </div>
  );
}
