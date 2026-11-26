import React, { useMemo } from "react";
import { Line } from "react-chartjs-2";
import { ChartCard, dayLabel, allZero } from "..";

interface Props {
  days: { date: string; sales: number }[];
  loading?: boolean;
  link?: string;
}

const DailySalesChart: React.FC<Props> = ({ days, loading, link }) => {
  const chartData = useMemo(
    () => ({
      labels: days.map((d) => dayLabel(d.date)),
      datasets: [
        {
          label: "Daily Revenue (₹)",
          data: days.map((d) => d.sales),
          borderColor: "#10b981",
          backgroundColor: "rgba(16, 185, 129, 0.2)",
          fill: true,
          tension: 0.3,
          pointRadius: 3,
          pointHoverRadius: 5,
        },
      ],
    }),
    [days]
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
      link={link} title="Daily Sales" subtitle="Invoiced sales per day" loading={loading} empty={allZero(days.map((d) => d.sales))}>
      <Line data={chartData} options={options} />
    </ChartCard>
  );
};

export default DailySalesChart;
