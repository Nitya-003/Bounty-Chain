import type { SystemStatus, IntrusionEvent, Alert, DroneStatus, CommunityMessage } from "@shared/schema";

export const mockSystemStatus: SystemStatus = {
  id: "1",
  voltage: "12.4V",
  current: "2.1A",
  connectivity: 98,
  battery: 87,
  solar: 94,
  lastUpdate: new Date(Date.now() - 2000),
};

export const mockIntrusionEvents: IntrusionEvent[] = [
  {
    id: "1",
    type: "human",
    severity: "critical",
    sector: "A",
    zone: "3",
    timestamp: new Date(Date.now() - 120000), 
    resolved: false,
    description: "Human intrusion detected",
  },
  {
    id: "2",
    type: "animal",
    severity: "warning",
    sector: "B",
    zone: "1",
    timestamp: new Date(Date.now() - 480000), 
    resolved: false,
    description: "Wildlife movement",
  },
  {
    id: "3",
    type: "system",
    severity: "normal",
    sector: "All",
    zone: "All",
    timestamp: new Date(Date.now() - 900000), 
    resolved: true,
    description: "System health check",
  },
  {
    id: "4",
    type: "human",
    severity: "critical",
    sector: "C",
    zone: "4",
    timestamp: new Date(Date.now() - 1920000), 
    resolved: false,
    description: "Fence tampering attempt",
  },
];

export const mockAlerts: Alert[] = [
  {
    id: "1",
    title: "Perimeter Breach Detected",
    message: "Multiple sensors triggered in Sector A, Zone 3. Human movement detected.",
    severity: "critical",
    timestamp: new Date(Date.now() - 120000),
    dismissed: false,
  },
  {
    id: "2",
    title: "Battery Level Warning",
    message: "Sector B power unit battery at 15%. Requires maintenance within 24 hours.",
    severity: "warning",
    timestamp: new Date(Date.now() - 300000),
    dismissed: false,
  },
  {
    id: "3",
    title: "System Test Completed",
    message: "Daily system integrity test passed. All sectors operational.",
    severity: "info",
    timestamp: new Date(Date.now() - 600000),
    dismissed: false,
  },
];

export const mockDroneStatus: DroneStatus[] = [
  {
    id: "1",
    name: "Drone Alpha",
    battery: 87,
    status: "active",
    mission: "Sector A Patrol",
    lastUpdate: new Date(),
  },
  {
    id: "2",
    name: "Drone Beta",
    battery: 62,
    status: "active",
    mission: "Tracking Target",
    lastUpdate: new Date(),
  },
  {
    id: "3",
    name: "Drone Gamma",
    battery: 15,
    status: "charging",
    mission: null,
    lastUpdate: new Date(),
  },
];

export const mockCommunityMessages: CommunityMessage[] = [
  {
    id: "1",
    sender: "Regional Security",
    message: "⚠️ Alert: Suspicious activity reported near industrial zone. All units on high alert.",
    timestamp: new Date(Date.now() - 180000),
    priority: "high",
  },
  {
    id: "2",
    sender: "Community Watch",
    message: "✅ All clear in Sector C. Regular patrol completed successfully.",
    timestamp: new Date(Date.now() - 300000),
    priority: "normal",
  },
  {
    id: "3",
    sender: "Emergency Response",
    message: "🚨 Wildlife corridor maintenance scheduled for tomorrow 6 AM - 12 PM. Expect reduced monitoring in affected areas.",
    timestamp: new Date(Date.now() - 600000),
    priority: "normal",
  },
];

export const mockAnalyticsData = {
  intrusionTrend: [
    { time: "00:00", count: 2 },
    { time: "04:00", count: 1 },
    { time: "08:00", count: 4 },
    { time: "12:00", count: 3 },
    { time: "16:00", count: 6 },
    { time: "20:00", count: 5 },
  ],
  threatDistribution: [
    { type: "Human", count: 42, color: "var(--destructive)" },
    { type: "Animal", count: 35, color: "var(--warning)" },
    { type: "Vehicle", count: 23, color: "var(--primary)" },
  ],
  systemMetrics: {
    totalEvents: 24,
    criticalEvents: 8,
    warningEvents: 16,
    flightHours: 247,
    missionsToday: 12,
    targetsTracked: 8,
    successRate: 94,
  },
};

export function getTimeAgo(date: Date): string {
  const now = new Date();
  const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);
  
  if (diffInSeconds < 60) {
    return `${diffInSeconds} seconds ago`;
  } else if (diffInSeconds < 3600) {
    const minutes = Math.floor(diffInSeconds / 60);
    return `${minutes} min ago`;
  } else if (diffInSeconds < 86400) {
    const hours = Math.floor(diffInSeconds / 3600);
    return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  } else {
    const days = Math.floor(diffInSeconds / 86400);
    return `${days} day${days > 1 ? 's' : ''} ago`;
  }
}
