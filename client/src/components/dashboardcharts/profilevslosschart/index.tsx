import React, { useMemo } from "react";
import { Bar } from "react-chartjs-2";
import { ChartCard, monthLabel, allZero, money } from "..";

interface Month {
  month: string;
  netSales: number;
  returnsNet: number;
  cogs: number;
  returnCogs: number;
  expensesNet: number;
  profit: number;
}

export interface ProfitLossChartProps {
  months: Month[];
  profit: number;
  costMissing: number;
  loading?: boolean;
}

const ProfitLossChart: React.FC<ProfitLossChartProps> = ({ months, profit, costMissing, loading }) => {
  const { chartData, chartOptions } = useMemo(() => {
    const values = months.map((m) => m.profit);
    const data = {
      labels: months.map((m) => monthLabel(m.month)),
      datasets: [
        {
          label: "Profit (₹)",
          data: values,
          backgroundColor: values.map((v) => (v >= 0 ? "rgba(16, 185, 129, 0.7)" : "rgba(239, 68, 68, 0.7)")),
          borderColor: values.map((v) => (v >= 0 ? "rgba(5, 150, 105, 1)" : "rgba(220, 38, 38, 1)")),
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
                `Net sales: ${money(m.netSales)}`,
                `Returns: −${money(m.returnsNet)}`,
                `Cost of goods: −${money(m.cogs - m.returnCogs)}`,
                `Expenses: −${money(m.expensesNet)}`,
                `Profit: ${money(m.profit)}`,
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
      title="Profit vs Loss Trend"
      subtitle="Sales − returns − cost of goods − expenses (GST excluded)"
      right={
        !loading && (
          <span className={`text-[11px] font-semibold whitespace-nowrap ${profit >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
            {money(profit)}
          </span>
        )
      }
      loading={loading}
      empty={allZero(months.flatMap((m) => [m.netSales, m.returnsNet, m.cogs, m.expensesNet]))}
      footer={
        costMissing > 0 && !loading ? (
          <p className="pt-1 text-[10.5px] text-amber-600">{costMissing} items have no purchase rate, their cost is taken as 0</p>
        ) : null
      }
    >
      <Bar data={chartData} options={chartOptions} />
    </ChartCard>
  );
};

export default ProfitLossChart;
