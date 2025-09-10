import React from "react";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { 
  ShieldCheck, 
  Activity, 
  BarChart3, 
  Bell, 
  Plane, 
  Users, 
  Settings 
} from "lucide-react";

interface SidebarProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
}

const navItems = [
  {
    id: "monitoring",
    label: "Live Monitoring", 
    icon: Activity,
    hasIndicator: true,
    indicatorColor: "bg-success"
  },
  {
    id: "analytics",
    label: "Analytics & Trends",
    icon: BarChart3,
  },
  {
    id: "alerts",
    label: "Alerts & Notifications",
    icon: Bell,
    badge: "3",
    badgeColor: "bg-destructive"
  },
  {
    id: "drone", 
    label: "Drone Surveillance",
    icon: Plane,
  },
  {
    id: "community",
    label: "Community & Reports",
    icon: Users,
  },
  {
    id: "system",
    label: "System Health",
    icon: Settings,
  },
];

export default function Sidebar({ activeTab, onTabChange }: SidebarProps) {
  return (
    <div className="fixed inset-y-0 left-0 z-50 w-64 bg-card border-r border-border">
      <div className="p-6 border-b border-border">
        <motion.div 
          className="flex items-center space-x-3"
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5 }}
        >
          <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center">
            <ShieldCheck className="h-5 w-5 text-primary-foreground" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-foreground">SecureLine</h1>
            <p className="text-xs text-muted-foreground">Control Center</p>
          </div>
        </motion.div>
      </div>

      <nav className="p-4 space-y-2">
        {navItems.map((item, index) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          
          return (
            <motion.button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className={`nav-item w-full flex items-center space-x-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                isActive 
                  ? 'bg-accent text-foreground' 
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground'
              }`}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.3, delay: index * 0.1 }}
              data-testid={`nav-${item.id}`}
            >
              <Icon className="h-4 w-4" />
              <span className="flex-1 text-left">{item.label}</span>

              {item.hasIndicator && (
                <div className={`w-2 h-2 ${item.indicatorColor} rounded-full animate-pulse`} />
              )}

              {item.badge && (
                <div className={`${item.badgeColor} text-destructive-foreground text-xs px-2 py-0.5 rounded-full`}>
                  {item.badge}
                </div>
              )}
            </motion.button>
          );
        })}
      </nav>
      
      <div className="absolute bottom-4 left-4 right-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.8 }}
        >
          <Card className="bg-muted p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-muted-foreground">System Status</span>
              <div className="w-2 h-2 bg-success rounded-full" />
            </div>
            <p className="text-xs text-foreground font-medium">All Systems Operational</p>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
