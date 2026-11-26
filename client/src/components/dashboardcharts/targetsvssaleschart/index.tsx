import React, { useMemo } from "react";
import { Bar } from "react-chartjs-2";
import { ChartCard, monthLabel, allZero } from "..";

interface Props {
  months: { month: string; sales: number; orders: number }[];
  monthlyTarget: number;
  loading?: boolean;
  link?: string;
}

const TargetVsSalesChart: React.FC<Props> = ({ months, monthlyTarget, loading, link }) => {
  const chartData = useMemo(
    () => ({
      labels: months.map((m) => monthLabel(m.month)),
      datasets: [
        { label: "Monthly Target", data: months.map(() => monthlyTarget), backgroundColor: "rgba(99, 102, 241, 0.8)" },
        { label: "Invoiced Sales", data: months.map((m) => m.sales), backgroundColor: "rgba(59, 130, 246, 0.8)" },
        { label: "Booked Orders", data: months.map((m) => m.orders), backgroundColor: "rgba(16, 185, 129, 0.8)" },
      ],
    }),
    [months, monthlyTarget]
  );

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: "top" as const, labels: { font: { size: 10 } } },
      tooltip: { mode: "index" as const, intersect: false },
    },
    scales: {
      y: { beginAtZero: true, ticks: { font: { size: 10 } }, title: { display: true, text: "Amount (₹)", font: { size: 10 } } },
      x: { ticks: { font: { size: 10 } } },
    },
  };

  return (
    <ChartCard
      link={link}
      title="Target vs Sales"
      subtitle="Staff targets against invoiced sales and booked orders"
      loading={loading}
      empty={allZero([monthlyTarget, ...months.flatMap((m) => [m.sales, m.orders])])}
    >
      <Bar data={chartData} options={options} />
    </ChartCard>
  );
};

export default TargetVsSalesChart;
