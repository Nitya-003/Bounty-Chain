import React, { useState } from "react";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAlerts } from "@/hooks/use-mock-data";
import { getTimeAgo } from "@/lib/mock-data";
import { AlertCircle, AlertTriangle, Info, CheckCircle, ShieldAlert, BatteryWarning } from "lucide-react";

export default function AlertsFeed() {
  const { data: alerts = [], isLoading } = useAlerts();
  const [activeFilter, setActiveFilter] = useState("critical");

  const alertSummary = {
    critical: alerts.filter(a => a.severity === "critical" && !a.dismissed).length,
    warning: alerts.filter(a => a.severity === "warning" && !a.dismissed).length,
    info: alerts.filter(a => a.severity === "info" && !a.dismissed).length,
    resolved: alerts.filter(a => a.dismissed).length + 156, 
  };

  const getSeverityIcon = (severity: string, title: string) => {
    if (title.includes("Battery")) return BatteryWarning;
    if (title.includes("Breach")) return ShieldAlert;
    
    switch(severity) {
      case 'critical': return AlertCircle;
      case 'warning': return AlertTriangle;
      case 'info': return Info;
      default: return CheckCircle;
    }
  };

  const getSeverityColor = (severity: string) => {
    switch(severity) {
      case 'critical': return 'destructive';
      case 'warning': return 'warning'; 
      case 'info': return 'primary';
      default: return 'success';
    }
  };

  const getBorderColor = (severity: string) => {
    switch(severity) {
      case 'critical': return 'border-destructive/20 bg-destructive/5';
      case 'warning': return 'border-warning/20 bg-warning/5';
      case 'info': return 'border-primary/20 bg-primary/5';
      default: return 'border-success/20 bg-success/5';
    }
  };

  const filteredAlerts = alerts.filter(alert => 
    activeFilter === "all" || alert.severity === activeFilter
  );

  if (isLoading) {
    return (
      <div className="space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 mb-8">
          {[1,2,3,4].map(i => (
            <div key={i} className="animate-pulse bg-muted h-24 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {[
          { key: 'critical', label: 'Critical Alerts', count: alertSummary.critical, icon: AlertCircle, color: 'destructive' },
          { key: 'warning', label: 'Warnings', count: alertSummary.warning, icon: AlertTriangle, color: 'warning' },
          { key: 'info', label: 'Info Alerts', count: alertSummary.info, icon: Info, color: 'primary' },
          { key: 'resolved', label: 'Resolved', count: alertSummary.resolved, icon: CheckCircle, color: 'success' },
        ].map((item, index) => {
          const Icon = item.icon;
          return (
            <motion.div
              key={item.key}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
            >
              <Card className={`p-4 border ${getBorderColor(item.color)}`}>
                <div className="text-center">
                  <div className={`w-12 h-12 bg-${item.color}/10 rounded-lg flex items-center justify-center mx-auto mb-2`}>
                    <Icon className={`h-6 w-6 text-${item.color}`} />
                  </div>
                  <p className={`text-2xl font-bold text-${item.color}`} data-testid={`alert-count-${item.key}`}>
                    {item.count}
                  </p>
                  <p className="text-sm text-muted-foreground">{item.label}</p>
                </div>
              </Card>
            </motion.div>
          );
        })}
      </div>

      <Card className="p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-foreground">Real-time Alert Feed</h2>
          <div className="flex items-center space-x-2">
            <Button
              variant={activeFilter === "critical" ? "default" : "ghost"}
              size="sm"
              onClick={() => setActiveFilter("critical")}
              className={activeFilter === "critical" ? "bg-destructive/10 text-destructive" : ""}
              data-testid="filter-critical"
            >
              Critical
            </Button>
            <Button
              variant={activeFilter === "all" ? "default" : "ghost"}
              size="sm"
              onClick={() => setActiveFilter("all")}
              className="text-muted-foreground hover:bg-accent"
              data-testid="filter-all"
            >
              All
            </Button>
          </div>
        </div>
        
        <div className="space-y-4 max-h-96 overflow-y-auto" data-testid="alerts-feed">
          {filteredAlerts.map((alert, index) => {
            const Icon = getSeverityIcon(alert.severity, alert.title);
            return (
              <motion.div
                key={alert.id}
                className={`flex items-start space-x-4 p-4 border rounded-lg ${getBorderColor(alert.severity)}`}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.1 }}
                data-testid={`alert-${alert.id}`}
              >
                <div className={`w-10 h-10 bg-${getSeverityColor(alert.severity)}/10 rounded-lg flex items-center justify-center flex-shrink-0`}>
                  <Icon className={`h-5 w-5 text-${getSeverityColor(alert.severity)}`} />
                </div>
                
                <div className="flex-1">
                  <div className="flex items-center justify-between mb-1">
                    <h4 className="text-sm font-medium text-foreground">{alert.title}</h4>
                    <span className="text-xs text-muted-foreground">
                      {alert.timestamp ? getTimeAgo(alert.timestamp) : 'Unknown time'}
                    </span>
                  </div>
                  
                  <p className="text-sm text-muted-foreground mb-2">{alert.message}</p>
                  
                  <div className="flex items-center space-x-2">
                    <Badge variant={getSeverityColor(alert.severity) as any}>
                      {alert.severity.toUpperCase()}
                    </Badge>
                    
                    {alert.severity === 'critical' && (
                      <Button 
                        variant="link" 
                        size="sm" 
                        className="text-xs text-primary hover:underline p-0 h-auto"
                        data-testid={`investigate-${alert.id}`}
                      >
                        Investigate
                      </Button>
                    )}
                    
                    {alert.severity === 'warning' && alert.title.includes('Battery') && (
                      <Button 
                        variant="link" 
                        size="sm" 
                        className="text-xs text-primary hover:underline p-0 h-auto"
                        data-testid={`schedule-maintenance-${alert.id}`}
                      >
                        Schedule Maintenance
                      </Button>
                    )}
                    
                    <Button 
                      variant="link" 
                      size="sm" 
                      className="text-xs text-muted-foreground hover:text-foreground p-0 h-auto"
                      data-testid={`dismiss-${alert.id}`}
                    >
                      Dismiss
                    </Button>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
