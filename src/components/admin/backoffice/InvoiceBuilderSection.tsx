import React, { useState } from 'react';

interface InvoiceBuilderSectionProps {
  todayStr: string;
}

export const InvoiceBuilderSection: React.FC<InvoiceBuilderSectionProps> = ({ todayStr }) => {
  const [invClient, setInvClient] = useState('');
  const [invPhone, setInvPhone] = useState('');
  const [invDate, setInvDate] = useState(todayStr);
  const [invNumber, setInvNumber] = useState(
    () => `RL-INV-${Math.floor(1000 + Math.random() * 9000)}`
  );
  const [invLines, setInvLines] = useState([
    { desc: 'VIP Venue Hire / Private Event', qty: 1, price: 25000 },
  ]);

  const invoiceSubtotal = invLines.reduce((sum, l) => sum + Number(l.qty) * Number(l.price), 0);

  return (
    <div className="bg-zinc-950 border border-zinc-800 p-6 rounded-2xl space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
          🧾 Printable Corporate / Private Event Invoice Builder
        </h4>
        <button
          onClick={() => window.print()}
          className="bg-amber-500 hover:bg-amber-600 text-black font-bold px-4 py-2 rounded-xl text-xs"
        >
          🖨️ Print / Save as PDF
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
        <input
          type="text"
          placeholder="Client / Company Name"
          value={invClient}
          onChange={(e) => setInvClient(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-white"
        />
        <input
          type="tel"
          placeholder="Client Phone"
          value={invPhone}
          onChange={(e) => setInvPhone(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-white font-mono"
        />
        <input
          type="date"
          value={invDate}
          onChange={(e) => setInvDate(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-white font-mono"
        />
        <input
          type="text"
          value={invNumber}
          onChange={(e) => setInvNumber(e.target.value)}
          className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-amber-400 font-mono font-bold"
        />
      </div>

      <div className="space-y-2 text-xs">
        {invLines.map((line, idx) => (
          <div key={idx} className="grid grid-cols-12 gap-2">
            <input
              type="text"
              placeholder="Description"
              value={line.desc}
              onChange={(e) => {
                const copy = [...invLines];
                copy[idx].desc = e.target.value;
                setInvLines(copy);
              }}
              className="col-span-6 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-white"
            />
            <input
              type="number"
              min={1}
              value={line.qty}
              onChange={(e) => {
                const copy = [...invLines];
                copy[idx].qty = Number(e.target.value) || 1;
                setInvLines(copy);
              }}
              className="col-span-2 bg-zinc-900 border border-zinc-800 rounded-xl px-2 py-2 text-white font-mono text-center"
            />
            <input
              type="number"
              min={0}
              value={line.price}
              onChange={(e) => {
                const copy = [...invLines];
                copy[idx].price = Number(e.target.value) || 0;
                setInvLines(copy);
              }}
              className="col-span-3 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-white font-mono"
            />
            <button
              onClick={() => setInvLines(invLines.filter((_, i) => i !== idx))}
              className="col-span-1 text-red-400 font-bold"
            >
              ✕
            </button>
          </div>
        ))}
        <button
          onClick={() => setInvLines([...invLines, { desc: '', qty: 1, price: 0 }])}
          className="text-amber-400 font-bold underline"
        >
          + Add Line Item
        </button>
      </div>

      <div className="bg-white text-black p-6 rounded-2xl space-y-3 text-xs">
        <div className="flex justify-between items-start border-b border-zinc-200 pb-3">
          <div>
            <h5 className="font-serif font-black text-base">RAPID LOUNGE VOI</h5>
            <p className="text-[10px] text-zinc-600">WhatsApp / Tel: 0788652156</p>
            <p className="text-[10px] text-zinc-600">M-Pesa Till: 1815773 • Head Office: 1346033</p>
          </div>
          <div className="text-right font-mono">
            <p className="font-black text-sm">INVOICE</p>
            <p className="text-[10px]">{invNumber}</p>
            <p className="text-[10px]">{invDate}</p>
          </div>
        </div>
        <p className="text-[11px]">
          <strong>Bill To:</strong> {invClient || 'Client Name'} {invPhone ? `(${invPhone})` : ''}
        </p>
        <table className="w-full text-left border-t border-b border-zinc-200">
          <thead className="text-[10px] uppercase text-zinc-500">
            <tr>
              <th className="py-2">Item</th>
              <th className="py-2 text-center">Qty</th>
              <th className="py-2 text-right">Amount (KES)</th>
            </tr>
          </thead>
          <tbody>
            {invLines.map((l, i) => (
              <tr key={i} className="border-t border-zinc-100">
                <td className="py-1.5">{l.desc || '-'}</td>
                <td className="py-1.5 text-center font-mono">{l.qty}</td>
                <td className="py-1.5 text-right font-mono">
                  {(Number(l.qty) * Number(l.price)).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="text-right font-mono text-sm font-black pt-1">
          TOTAL DUE: KES {invoiceSubtotal.toLocaleString()}
        </div>
      </div>
    </div>
  );
};