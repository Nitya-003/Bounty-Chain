import React from "react";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useDroneStatus, useAnalyticsData } from "@/hooks/use-mock-data";
import { Play, Target, Home, Activity } from "lucide-react";

export default function DroneSurveillance() {
  const { data: drones = [], isLoading: dronesLoading } = useDroneStatus();
  const { data: analytics, isLoading: analyticsLoading } = useAnalyticsData();

  const getStatusColor = (status: string) => {
    switch(status) {
      case 'active': return 'success';
      case 'charging': return 'muted';
      case 'idle': return 'warning';
      default: return 'secondary';
    }
  };

  const getBatteryColor = (battery: number) => {
    if (battery > 60) return 'success';
    if (battery > 30) return 'warning';
    return 'destructive';
  };

  if (dronesLoading || analyticsLoading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 animate-pulse bg-muted h-96 rounded-xl" />
        <div className="animate-pulse bg-muted h-96 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <div className="lg:col-span-2">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <Card className="p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-foreground">Live Drone Feed</h2>
              <div className="flex items-center space-x-2">
                <div className="w-2 h-2 bg-destructive rounded-full animate-pulse" />
                <span className="text-sm text-muted-foreground">LIVE</span>
              </div>
            </div>
            
            <div className="relative bg-muted rounded-lg h-80 overflow-hidden" data-testid="drone-feed">
              <img 
                src="https://images.unsplash.com/photo-1473968512647-3e447244af8f?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&h=600" 
                alt="Aerial surveillance view of industrial security perimeter with electric fence" 
                className="w-full h-full object-cover"
              />
              
              <div className="absolute top-4 left-4 bg-black/70 text-white px-3 py-2 rounded-lg text-sm font-mono">
                <div>ALT: 50m | SPD: 12 km/h</div>
                <div>BAT: 78% | SIG: 95%</div>
              </div>
              
              <motion.div 
                className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2"
                animate={{ scale: [1, 1.1, 1] }}
                transition={{ duration: 2, repeat: Infinity }}
              >
                <div className="w-8 h-8 border-2 border-destructive rounded-full animate-ping" />
                <div className="absolute inset-0 w-8 h-8 border-2 border-destructive rounded-full" />
              </motion.div>

              <div className="absolute bottom-4 right-4 bg-black/70 text-white px-3 py-2 rounded-lg text-xs">
                Auto-Track Mode: ACTIVE
              </div>
            </div>
            

            <div className="mt-6 grid grid-cols-3 gap-4">
              <Button 
                className="flex items-center justify-center space-x-2 bg-success text-success-foreground hover:bg-success/90"
                data-testid="drone-launch"
              >
                <Play className="h-4 w-4" />
                <span>Launch</span>
              </Button>
              
              <Button 
                className="flex items-center justify-center space-x-2"
                data-testid="drone-auto-track"
              >
                <Target className="h-4 w-4" />
                <span>Auto-Track</span>
              </Button>
              
              <Button 
                variant="secondary"
                className="flex items-center justify-center space-x-2 bg-warning text-warning-foreground hover:bg-warning/90"
                data-testid="drone-return"
              >
                <Home className="h-4 w-4" />
                <span>Return</span>
              </Button>
            </div>
          </Card>
        </motion.div>
      </div>

      <div className="space-y-6">

        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
        >
          <Card className="p-6">
            <h3 className="text-lg font-semibold text-foreground mb-4">Active Drones</h3>
            
            <div className="space-y-4">
              {drones.map((drone, index) => (
                <motion.div
                  key={drone.id}
                  className={`flex items-center justify-between p-3 border rounded-lg ${
                    drone.status === 'active' 
                      ? 'bg-success/10 border-success/20' 
                      : drone.status === 'charging'
                      ? 'bg-muted/50 border-border'
                      : 'bg-warning/10 border-warning/20'
                  }`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.1 }}
                  data-testid={`drone-${drone.id}`}
                >
                  <div>
                    <p className="text-sm font-medium text-foreground">{drone.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {drone.mission || 'Standby'}
                    </p>
                  </div>
                  
                  <div className="text-right">
                    <div className={`w-2 h-2 rounded-full mb-1 ${
                      drone.status === 'active' 
                        ? 'bg-success animate-pulse' 
                        : drone.status === 'charging'
                        ? 'bg-muted-foreground'
                        : 'bg-warning'
                    }`} />
                    <p className={`text-xs ${
                      getBatteryColor(drone.battery) === 'success' 
                        ? 'text-success' 
                        : getBatteryColor(drone.battery) === 'warning'
                        ? 'text-warning'
                        : 'text-destructive'
                    }`}>
                      {drone.battery}% Battery
                    </p>
                  </div>
                </motion.div>
              ))}
            </div>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.4 }}
        >
          <Card className="p-6">
            <h3 className="text-lg font-semibold text-foreground mb-4">Flight Statistics</h3>
            
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Total Flight Hours</span>
                <span className="text-sm font-medium text-foreground" data-testid="flight-hours">
                  {analytics?.systemMetrics.flightHours}h
                </span>
              </div>
              
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Missions Today</span>
                <span className="text-sm font-medium text-foreground" data-testid="missions-today">
                  {analytics?.systemMetrics.missionsToday}
                </span>
              </div>
              
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Targets Tracked</span>
                <span className="text-sm font-medium text-foreground" data-testid="targets-tracked">
                  {analytics?.systemMetrics.targetsTracked}
                </span>
              </div>
              
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Success Rate</span>
                <span className="text-sm font-medium text-success" data-testid="success-rate">
                  {analytics?.systemMetrics.successRate}%
                </span>
              </div>
            </div>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
