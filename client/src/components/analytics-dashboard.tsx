import React from "react";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { useAnalyticsData } from "@/hooks/use-mock-data";

export default function AnalyticsDashboard() {
  const { data: analytics, isLoading } = useAnalyticsData();

  const timeRanges = [
    { id: "24h", label: "24H", active: true },
    { id: "7d", label: "7D" },
    { id: "30d", label: "30D" },
  ];

  if (isLoading || !analytics) {
    return (
      <div className="space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
          <div className="lg:col-span-3">
            <div className="animate-pulse bg-muted h-8 rounded w-1/3 mb-6" />
            <div className="flex space-x-2">
              {[1, 2, 3].map(i => (
                <div key={i} className="animate-pulse bg-muted h-10 w-16 rounded" />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-foreground">Analytics Dashboard</h2>
        <div className="flex items-center space-x-2">
          {timeRanges.map((range) => (
            <Button
              key={range.id}
              variant={range.active ? "default" : "ghost"}
              size="sm"
              className={range.active ? "" : "text-muted-foreground hover:bg-accent"}
              data-testid={`time-range-${range.id}`}
            >
              {range.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <Card className="p-6">
            <h3 className="text-lg font-semibold text-foreground mb-4">
              Intrusion Events Over Time
            </h3>
            
            <div className="h-64" data-testid="intrusion-chart">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={analytics.intrusionTrend}>
                  <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                  <XAxis 
                    dataKey="time" 
                    tick={{ fontSize: 12 }}
                    className="text-muted-foreground"
                  />
                  <YAxis 
                    tick={{ fontSize: 12 }}
                    className="text-muted-foreground"
                  />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'hsl(var(--card))', 
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px'
                    }}
                  />
                  <Line 
                    type="monotone" 
                    dataKey="count" 
                    stroke="hsl(var(--destructive))" 
                    strokeWidth={2}
                    dot={{ fill: 'hsl(var(--destructive))', strokeWidth: 2, r: 4 }}
                    activeDot={{ r: 6, fill: 'hsl(var(--destructive))' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            
            <div className="mt-4 grid grid-cols-3 gap-4 text-center">
              <div>
                <p className="text-2xl font-bold text-foreground" data-testid="total-events">
                  {analytics.systemMetrics.totalEvents}
                </p>
                <p className="text-xs text-muted-foreground">Total Events</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-destructive" data-testid="critical-events">
                  {analytics.systemMetrics.criticalEvents}
                </p>
                <p className="text-xs text-muted-foreground">Critical</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-warning" data-testid="warning-events">
                  {analytics.systemMetrics.warningEvents}
                </p>
                <p className="text-xs text-muted-foreground">Warnings</p>
              </div>
            </div>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <Card className="p-6">
            <h3 className="text-lg font-semibold text-foreground mb-4">
              Threat Type Distribution
            </h3>
            
            <div className="h-64" data-testid="threat-distribution-chart">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics.threatDistribution}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    paddingAngle={5}
                    dataKey="count"
                  >
                    {analytics.threatDistribution.map((entry, index) => (
                      <Cell 
                        key={`cell-${index}`} 
                        fill={entry.color}
                      />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'hsl(var(--card))', 
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px'
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            
            <div className="mt-4 space-y-3">
              {analytics.threatDistribution.map((item, index) => (
                <div key={item.type} className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <div 
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="text-sm text-foreground">{item.type}</span>
                  </div>
                  <span className="text-sm font-medium text-foreground" data-testid={`threat-percent-${item.type.toLowerCase()}`}>
                    {Math.round((item.count / analytics.threatDistribution.reduce((sum, t) => sum + t.count, 0)) * 100)}%
                  </span>
                </div>
              ))}
            </div>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
