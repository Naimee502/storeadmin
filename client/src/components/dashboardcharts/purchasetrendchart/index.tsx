import React, { useMemo } from "react";
import { Bar } from "react-chartjs-2";
import { ChartCard, monthLabel, allZero, money } from "..";

interface Month {
  month: string;
  sales: number;
  purchases: number;
  purchaseReturns: number;
  orders: number;
}

export interface PurchaseTrendChartProps {
  months: Month[];
  loading?: boolean;
  link?: string;
}

/** Monthly sales, purchases (after debit notes) and sales orders booked, side by side. */
const PurchaseTrendChart: React.FC<PurchaseTrendChartProps> = ({ months, loading, link }) => {
  const { chartData, chartOptions, totalPurchase } = useMemo(() => {
    const purchase = months.map((m) => (Number(m.purchases) || 0) - (Number(m.purchaseReturns) || 0));
    const data = {
      labels: months.map((m) => monthLabel(m.month)),
      datasets: [
        { label: "Sales", data: months.map((m) => Number(m.sales) || 0), backgroundColor: "rgba(79, 70, 229, 0.75)" },
        { label: "Purchase", data: purchase, backgroundColor: "rgba(245, 158, 11, 0.75)" },
        { label: "Sales Orders", data: months.map((m) => Number(m.orders) || 0), backgroundColor: "rgba(16, 185, 129, 0.75)" },
      ],
    };
    const options = {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "top" as const, labels: { boxWidth: 10, font: { size: 10 } } },
        tooltip: { callbacks: { label: (c: any) => `${c.dataset.label}: ${money(c.raw)}` } },
      },
      scales: {
        y: { ticks: { font: { size: 10 } }, title: { display: true, text: "Amount (₹)", font: { size: 10 } } },
        x: { ticks: { font: { size: 10 } } },
      },
    };
    return { chartData: data, chartOptions: options, totalPurchase: purchase.reduce((t, v) => t + v, 0) };
  }, [months]);

  return (
    <ChartCard
      link={link}
      title="Sales vs Purchase"
      subtitle="Invoiced sales, purchases (after returns) and sales orders per month"
      right={!loading && <span className="text-[11px] font-semibold whitespace-nowrap text-amber-600">{money(totalPurchase)}</span>}
      loading={loading}
      empty={allZero(months.flatMap((m) => [m.sales, m.purchases, m.orders]))}
    >
      <Bar data={chartData} options={chartOptions} />
    </ChartCard>
  );
};

export default PurchaseTrendChart;
