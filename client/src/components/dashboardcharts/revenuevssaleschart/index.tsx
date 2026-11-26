import React, { useMemo } from "react";
import { Bar } from "react-chartjs-2";
import { ChartCard, dayLabel, allZero } from "..";

interface Props {
  days: { date: string; sales: number; units: number }[];
  loading?: boolean;
  link?: string;
}

const RevenueAndSalesChart: React.FC<Props> = ({ days, loading, link }) => {
  const chartData = useMemo(
    () => ({
      labels: days.map((d) => dayLabel(d.date)),
      datasets: [
        { label: "Revenue (₹)", data: days.map((d) => d.sales), backgroundColor: "#3b82f6", yAxisID: "y1" },
        { label: "Units Sold", data: days.map((d) => d.units), backgroundColor: "#f59e0b", yAxisID: "y2" },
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
      y1: {
        type: "linear" as const,
        display: true,
        position: "left" as const,
        beginAtZero: true,
        ticks: { font: { size: 10 } },
        title: { display: true, text: "Revenue (₹)", font: { size: 10 } },
      },
      y2: {
        type: "linear" as const,
        display: true,
        position: "right" as const,
        beginAtZero: true,
        grid: { drawOnChartArea: false },
        ticks: { font: { size: 10 } },
        title: { display: true, text: "Units Sold", font: { size: 10 } },
      },
      x: { ticks: { font: { size: 10 } } },
    },
  };

  return (
    <ChartCard
      link={link}
      title="Revenue & Volume"
      subtitle="Daily invoiced sales and units"
      loading={loading}
      empty={allZero(days.flatMap((d) => [d.sales, d.units]))}
    >
      <Bar data={chartData} options={options} />
    </ChartCard>
  );
};

export default RevenueAndSalesChart;
