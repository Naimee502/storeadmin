import React, { useMemo, useState } from "react";
import { Bar } from "react-chartjs-2";
import FormField from "../../formfiled";
import { ChartCard, allZero } from "..";

interface Salesman {
  id: string | null;
  name: string;
  sales: number;
  orders: number;
}

interface Props {
  salesmen: Salesman[];
  loading?: boolean;
  link?: string;
}

const ALL = "__all";
const keyOf = (s: Salesman) => s.id || "__none";

const SalesmenWiseSalesChart: React.FC<Props> = ({ salesmen, loading, link }) => {
  const [selected, setSelected] = useState<string>(ALL);

  const shown = useMemo(
    () => (selected === ALL ? salesmen : salesmen.filter((s) => keyOf(s) === selected)),
    [salesmen, selected]
  );

  const chartData = {
    labels: shown.map((s) => s.name),
    datasets: [
      { label: "Invoiced Sales (₹)", data: shown.map((s) => s.sales), backgroundColor: "#3b82f6" },
      { label: "Booked Orders (₹)", data: shown.map((s) => s.orders), backgroundColor: "#10b981" },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: "top" as const, labels: { font: { size: 10 } } },
      tooltip: { mode: "index" as const, intersect: false },
    },
    scales: {
      y: { beginAtZero: true, ticks: { font: { size: 10 } } },
      x: { ticks: { font: { size: 10 } } },
    },
  };

  return (
    <ChartCard
      link={link}
      title="Salesman Sales"
      subtitle="Invoiced sales and booked orders per salesman"
      right={
        <div className="w-36 shrink-0">
          <FormField
            label=""
            name="salesman"
            type="select"
            searchable
            placeholder="All Salesmen"
            value={selected}
            options={[{ value: ALL, label: "All Salesmen" }, ...salesmen.map((s) => ({ value: keyOf(s), label: s.name }))]}
            onChange={(e: any) => setSelected(e.target.value || ALL)}
          />
        </div>
      }
      loading={loading}
      empty={allZero(shown.flatMap((s) => [s.sales, s.orders]))}
    >
      <Bar data={chartData} options={options} />
    </ChartCard>
  );
};

export default SalesmenWiseSalesChart;
