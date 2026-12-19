import React, { useMemo } from "react";
import { Bar } from "react-chartjs-2";
import { ChartCard, monthLabel, allZero, money } from "..";

interface Month {
  month: string;
  itemSales?: number | null;
  itemCost?: number | null;
  itemProfit?: number | null;
}

export interface ItemProfitChartProps {
  months: Month[];
  profit: number;
  loading?: boolean;
  link?: string;
}

/** Monthly profit on products sold: sales less the cost of those items, as the Product Profit report. */
const ItemProfitChart: React.FC<ItemProfitChartProps> = ({ months, profit, loading, link }) => {
  const { chartData, chartOptions } = useMemo(() => {
    const values = months.map((m) => Number(m.itemProfit) || 0);
    const data = {
      labels: months.map((m) => monthLabel(m.month)),
      datasets: [
        {
          label: "Product Profit (₹)",
          data: values,
          backgroundColor: values.map((v) => (v >= 0 ? "rgba(79, 70, 229, 0.7)" : "rgba(239, 68, 68, 0.7)")),
          borderColor: values.map((v) => (v >= 0 ? "rgba(67, 56, 202, 1)" : "rgba(220, 38, 38, 1)")),
          borderWidth: 1,
        },
      ],
    };
    const options = {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (c: any) => {
              const m = months[c.dataIndex];
              return [
                `Sales (before GST): ${money(Number(m.itemSales) || 0)}`,
                `Cost of products sold: −${money(Number(m.itemCost) || 0)}`,
                `Profit: ${money(Number(m.itemProfit) || 0)}`,
              ];
            },
          },
        },
      },
      scales: {
        y: { ticks: { font: { size: 10 } }, title: { display: true, text: "Amount (₹)", font: { size: 10 } } },
        x: { ticks: { font: { size: 10 } } },
      },
    };
    return { chartData: data, chartOptions: options };
  }, [months]);

  return (
    <ChartCard
      link={link}
      title="Product Profit Trend"
      subtitle="Sales − cost of products sold (GST excluded)"
      right={
        !loading && (
          <span className={`text-[11px] font-semibold whitespace-nowrap ${profit >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
            {money(profit)}
          </span>
        )
      }
      loading={loading}
      empty={allZero(months.flatMap((m) => [Number(m.itemSales) || 0, Number(m.itemCost) || 0]))}
    >
      <Bar data={chartData} options={chartOptions} />
    </ChartCard>
  );
};

export default ItemProfitChart;
