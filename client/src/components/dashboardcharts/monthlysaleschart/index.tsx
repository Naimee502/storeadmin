import React, { useMemo } from "react";
import { Line } from "react-chartjs-2";
import { ChartCard, monthLabel, allZero } from "..";

interface Props {
  months: { month: string; sales: number; units: number }[];
  loading?: boolean;
  link?: string;
}

const MonthlySalesChart: React.FC<Props> = ({ months, loading, link }) => {
  const chartData = useMemo(
    () => ({
      labels: months.map((m) => monthLabel(m.month)),
      datasets: [
        {
          label: "Revenue (₹)",
          data: months.map((m) => m.sales),
          borderColor: "rgba(53, 162, 235, 1)",
          backgroundColor: "rgba(53, 162, 235, 0.2)",
          fill: true,
          yAxisID: "y1",
          tension: 0.4,
          pointRadius: 3,
          pointHoverRadius: 5,
        },
        {
          label: "Units Sold",
          data: months.map((m) => m.units),
          borderColor: "rgba(245, 158, 11, 1)",
          backgroundColor: "rgba(245, 158, 11, 0.2)",
          fill: true,
          yAxisID: "y2",
          tension: 0.4,
          pointRadius: 3,
          pointHoverRadius: 5,
        },
      ],
    }),
    [months]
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
        title: { display: true, text: "Units Sold (base units)", font: { size: 10 } },
      },
      x: { ticks: { font: { size: 10 } } },
    },
  };

  return (
    <ChartCard
      link={link}
      title="Monthly Revenue & Units"
      subtitle="Invoiced sales (with GST) and units sold per month"
      loading={loading}
      empty={allZero(months.flatMap((m) => [m.sales, m.units]))}
    >
      <Line data={chartData} options={options} />
    </ChartCard>
  );
};

export default MonthlySalesChart;
