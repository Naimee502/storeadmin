import React from "react";
import { Doughnut } from "react-chartjs-2";
import { ChartCard, allZero } from "..";

interface Props {
  purchasedIn: number;
  soldOut: number;
  transferredOut: number;
  currentStock: number;
  loading?: boolean;
  link?: string;
}

const qty = (n: number) => (Number(n) || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

const StockInOutDoughnutChart: React.FC<Props> = ({ purchasedIn, soldOut, transferredOut, currentStock, loading, link }) => {
  const doughnutData = {
    labels: ["Purchased In", "Sold Out", "Transfers Out"],
    datasets: [
      {
        data: [purchasedIn, soldOut, transferredOut],
        backgroundColor: ["#10b981", "#ef4444", "#f59e0b"],
        borderWidth: 1,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "50%",
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: (c: any) => `${c.label}: ${qty(c.parsed)}` } },
    },
  };

  const tiles = [
    { label: "Purchased In", value: purchasedIn, box: "bg-emerald-50 border-emerald-100", dot: "bg-emerald-500", text: "text-emerald-800", num: "text-emerald-900" },
    { label: "Sold Out", value: soldOut, box: "bg-rose-50 border-rose-100", dot: "bg-rose-500", text: "text-rose-800", num: "text-rose-900" },
    { label: "Transfers Out", value: transferredOut, box: "bg-amber-50 border-amber-100", dot: "bg-amber-500", text: "text-amber-800", num: "text-amber-900" },
    { label: "Current Stock", value: currentStock, box: "bg-indigo-50 border-indigo-100", dot: "bg-indigo-500", text: "text-indigo-800", num: "text-indigo-900" },
  ];

  return (
    <ChartCard
      link={link}
      title="Inventory Movement"
      subtitle="Stock in and out in the period, current stock now (base units)"
      loading={loading}
      empty={allZero([purchasedIn, soldOut, transferredOut])}
      footer={
        <div className="grid grid-cols-2 gap-1.5 text-left pt-1.5 border-t border-slate-100">
          {tiles.map((t) => (
            <div key={t.label} className={`px-1.5 py-1 rounded border ${t.box}`}>
              <p className={`flex items-center gap-1 text-[10.5px] font-semibold capitalize tracking-tight leading-none ${t.text}`}>
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${t.dot}`} />
                {t.label}
              </p>
              <p className={`text-[13px] font-semibold mt-0.5 leading-none ${t.num}`}>{loading ? "…" : qty(t.value)}</p>
            </div>
          ))}
        </div>
      }
    >
      <Doughnut data={doughnutData} options={options} />
    </ChartCard>
  );
};

export default StockInOutDoughnutChart;
