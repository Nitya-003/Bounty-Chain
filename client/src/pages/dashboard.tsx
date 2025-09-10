import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Sidebar from "@/components/sidebar";
import Header from "@/components/header";
import StatusCard from "@/components/status-card";
import FenceMap from "@/components/fence-map";
import RecentEvents from "@/components/recent-events";
import AnalyticsDashboard from "@/components/analytics-dashboard";
import AlertsFeed from "@/components/alerts-feed";
import DroneSurveillance from "@/components/drone-surveillance";
import CommunityAlerts from "@/components/community-alerts";
import SystemHealth from "@/components/system-health";
import { useSystemStatus } from "@/hooks/use-mock-data";
import { Zap, Activity, AlertTriangle, Wifi } from "lucide-react";

const titles = {
  monitoring: {
    title: 'Live Fence Monitoring',
    subtitle: 'Real-time perimeter security dashboard'
  },
  analytics: {
    title: 'Analytics & Trends',
    subtitle: 'Security insights and data visualization'
  },
  alerts: {
    title: 'Alerts & Notifications',
    subtitle: 'Active security alerts and system notifications'
  },
  drone: {
    title: 'Drone Surveillance',
    subtitle: 'Automated aerial security monitoring'
  },
  community: {
    title: 'Community & Reports',
    subtitle: 'Community alerts and security reporting'
  },
  system: {
    title: 'System Health & Settings',
    subtitle: 'System configuration and maintenance'
  }
};

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState("monitoring");
  const { data: systemStatus } = useSystemStatus();

  const getHeaderInfo = () => {
    const info = titles[activeTab as keyof typeof titles];
    return info || { title: 'Dashboard', subtitle: 'SecureLine Control Center' };
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case "monitoring":
        return (
          <motion.div
            key="monitoring"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3 }}
            className="space-y-8"
          >
    
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <StatusCard
                title="Fence Voltage"
                value={systemStatus?.voltage || "12.4V"}
                status="Normal"
                icon={Zap}
                progress={85}
                statusColor="success"
                delay={0}
              />
              <StatusCard
                title="Current Draw"
                value={systemStatus?.current || "2.1A"}
                status="Elevated"
                icon={Activity}
                progress={65}
                statusColor="warning"
                delay={0.1}
              />
              <StatusCard
                title="Active Alerts"
                value="3"
                status="Active"
                icon={AlertTriangle}
                progress={30}
                statusColor="destructive"
                delay={0.2}
              />
              <StatusCard
                title="Connectivity"
                value={`${systemStatus?.connectivity || 98}%`}
                status="Excellent"
                icon={Wifi}
                progress={systemStatus?.connectivity || 98}
                statusColor="success"
                delay={0.3}
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              <div className="lg:col-span-2">
                <FenceMap />
              </div>
              <div>
                <RecentEvents />
              </div>
            </div>
          </motion.div>
        );
      
      case "analytics":
        return (
          <motion.div
            key="analytics"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3 }}
          >
            <AnalyticsDashboard />
          </motion.div>
        );
      
      case "alerts":
        return (
          <motion.div
            key="alerts"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3 }}
          >
            <AlertsFeed />
          </motion.div>
        );
      
      case "drone":
        return (
          <motion.div
            key="drone"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3 }}
          >
            <DroneSurveillance />
          </motion.div>
        );
      
      case "community":
        return (
          <motion.div
            key="community"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3 }}
          >
            <CommunityAlerts />
          </motion.div>
        );
      
      case "system":
        return (
          <motion.div
            key="system"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3 }}
          >
            <SystemHealth />
          </motion.div>
        );
      
      default:
        return null;
    }
  };

  const headerInfo = getHeaderInfo();

  return (
    <div className="min-h-screen bg-background">
      <Sidebar activeTab={activeTab} onTabChange={setActiveTab} />
      
      <div className="ml-64">
        <Header title={headerInfo.title} subtitle={headerInfo.subtitle} />
        
        <main className="p-6">
          <AnimatePresence mode="wait">
            {renderTabContent()}
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
