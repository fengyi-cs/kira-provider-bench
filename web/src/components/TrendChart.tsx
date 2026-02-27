import { useEffect, useRef } from 'preact/hooks';
import {
  Chart,
  LineController,
  BarController,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Tooltip,
  Legend,
  Title,
  type ChartConfiguration,
  type ChartType
} from 'chart.js';
import type { ComparativeViewEntry } from '../types';
import type { MetricType } from '../hooks/useTrends';

Chart.register(
  LineController,
  BarController,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Tooltip,
  Legend,
  Title
);

export interface TrendChartProps {
  data: ComparativeViewEntry[];
  metric: MetricType;
  chartType: 'line' | 'bar';
}

const METRIC_LABELS: Record<MetricType, string> = {
  connectivity_rate: 'Connectivity Rate (%)',
  business_refusal_rate: 'Business Refusal Rate (%)',
  truncation_rate: 'Truncation Rate (%)',
  avg_response_time_ms: 'Avg Response Time (ms)',
  p95_response_time_ms: 'P95 Response Time (ms)',
};

const COLORS = [
  '#3b82f6', // blue-500
  '#ef4444', // red-500
  '#10b981', // emerald-500
  '#f59e0b', // amber-500
  '#8b5cf6', // violet-500
  '#ec4899', // pink-500
  '#06b6d4', // cyan-500
  '#84cc16', // lime-500
];

export function TrendChart({ data, metric, chartType }: TrendChartProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;

    // Extract all unique dates across all channels, sorted chronologically
    const allDates = new Set<string>();
    data.forEach(entry => {
      entry.trends.forEach(point => {
        // Use a formatted date string for labels
        const dateStr = new Date(point.run_created_at).toLocaleString();
        allDates.add(dateStr);
      });
    });
    
    // Sort dates chronologically
    const sortedDates = Array.from(allDates).sort((a, b) => new Date(a).getTime() - new Date(b).getTime());

    const datasets = data.map((entry, index) => {
      const color = COLORS[index % COLORS.length];
      
      // Map data points to the sorted dates
      const dataPoints = sortedDates.map(dateStr => {
        const point = entry.trends.find(p => new Date(p.run_created_at).toLocaleString() === dateStr);
        if (!point) return null;
        
        const val = point[metric];
        // Convert rates to percentages if needed, or just use raw values
        // Assuming rates are 0-1, multiply by 100 for display
        if (metric.endsWith('_rate') && typeof val === 'number') {
          return val * 100;
        }
        return val as number;
      });

      return {
        label: entry.channel_name,
        data: dataPoints,
        borderColor: color,
        backgroundColor: chartType === 'bar' ? color : `${color}33`, // Add transparency for line fill if we wanted it
        borderWidth: 2,
        tension: 0.3, // Smooth lines
        spanGaps: true, // Connect lines across missing data points
      };
    });

    const config: ChartConfiguration = {
      type: chartType as ChartType,
      data: {
        labels: sortedDates,
        datasets,
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: {
          duration: 500,
        },
        interaction: {
          mode: 'index',
          intersect: false,
        },
        plugins: {
          legend: {
            position: 'top',
          },
          title: {
            display: false,
          },
          tooltip: {
            callbacks: {
              label: (context) => {
                let label = context.dataset.label || '';
                if (label) {
                  label += ': ';
                }
                if (context.parsed.y !== null) {
                  label += metric.endsWith('_rate') 
                    ? `${context.parsed.y.toFixed(2)}%` 
                    : `${context.parsed.y.toFixed(0)} ms`;
                }
                return label;
              }
            }
          }
        },
        scales: {
          y: {
            beginAtZero: true,
            title: {
              display: true,
              text: METRIC_LABELS[metric],
            },
            max: metric.endsWith('_rate') ? 100 : undefined,
          },
          x: {
            ticks: {
              maxRotation: 45,
              minRotation: 45,
            }
          }
        },
      },
    };

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    chartRef.current = new Chart(canvasRef.current, config);

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [data, metric, chartType]);

  return (
    <div class="w-full h-[400px] relative">
      <canvas ref={canvasRef}></canvas>
    </div>
  );
}
