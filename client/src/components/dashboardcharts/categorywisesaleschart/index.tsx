import React, { useMemo, useState } from "react";
import { Bar } from "react-chartjs-2";
import FormField from "../../formfiled";
import { ChartCard, allZero, money } from "..";

interface Category {
  id: string | null;
  name: string;
  sales: number;
}

interface Props {
  categories: Category[];
  loading?: boolean;
  link?: string;
}

const ALL = "__all";
const keyOf = (c: Category) => c.id || "__none";

const CategoryWiseSalesChart: React.FC<Props> = ({ categories, loading, link }) => {
  const [selected, setSelected] = useState<string>(ALL);

  const shown = useMemo(
    () => (selected === ALL ? categories.slice(0, 10) : categories.filter((c) => keyOf(c) === selected)),
    [categories, selected]
  );

  const chartData = {
    labels: shown.map((c) => c.name),
    datasets: [{ label: "Sales (₹, GST excluded)", data: shown.map((c) => c.sales), backgroundColor: "#3b82f6" }],
  };

  const options = {
    indexAxis: "y" as const,
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: "top" as const, labels: { font: { size: 10 } } },
      tooltip: { callbacks: { label: (c: any) => money(c.parsed.x) } },
    },
    scales: {
      x: { beginAtZero: true, ticks: { font: { size: 10 } } },
      y: { ticks: { font: { size: 10 } } },
    },
  };

  return (
    <ChartCard
      link={link}
      title="Category Sales"
      subtitle={selected === ALL ? "Top 10 categories by sales value" : "Sales value for the chosen category"}
      right={
        <div className="w-36 shrink-0">
          <FormField
            label=""
            name="category"
            type="select"
            searchable
            placeholder="All Categories"
            value={selected}
            options={[{ value: ALL, label: "All Categories" }, ...categories.map((c) => ({ value: keyOf(c), label: c.name }))]}
            onChange={(e: any) => setSelected(e.target.value || ALL)}
          />
        </div>
      }
      loading={loading}
      empty={allZero(shown.map((c) => c.sales))}
    >
      <Bar data={chartData} options={options} />
    </ChartCard>
  );
};

export default CategoryWiseSalesChart;
