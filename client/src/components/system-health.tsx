import React from "react";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { useSystemStatus } from "@/hooks/use-mock-data";
import { useTheme } from "@/components/theme-provider";
import { Battery, Sun, Wifi, Wrench } from "lucide-react";

export default function SystemHealth() {
  const { data: systemStatus, isLoading } = useSystemStatus();
  const { theme, setTheme } = useTheme();

  const iotPlatforms = [
    { name: "AWS IoT Core", status: "connected", color: "bg-orange-500", initials: "AWS" },
    { name: "Azure IoT Hub", status: "connected", color: "bg-blue-500", initials: "AZ" },
    { name: "Google Cloud IoT", status: "reconnecting", color: "bg-red-500", initials: "GCP" },
  ];

  const getStatusColor = (status: string) => {
    switch(status) {
      case 'connected': return { dot: 'bg-success', text: 'text-success', bg: 'bg-success/10 border-success/20' };
      case 'reconnecting': return { dot: 'bg-warning animate-pulse', text: 'text-warning', bg: 'bg-warning/10 border-warning/20' };
      default: return { dot: 'bg-muted-foreground', text: 'text-muted-foreground', bg: 'bg-muted/50 border-border' };
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="animate-pulse bg-muted h-64 rounded-xl" />
          <div className="animate-pulse bg-muted h-64 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <Card className="p-6">
            <h2 className="text-lg font-semibold text-foreground mb-6">System Health Overview</h2>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="text-center p-4 bg-success/10 rounded-lg">
                <div className="w-12 h-12 bg-success/20 rounded-lg flex items-center justify-center mx-auto mb-2">
                  <Battery className="h-6 w-6 text-success" />
                </div>
                <p className="text-2xl font-bold text-success" data-testid="battery-level">
                  {systemStatus?.battery}%
                </p>
                <p className="text-xs text-muted-foreground">Battery Level</p>
              </div>
              
              <div className="text-center p-4 bg-success/10 rounded-lg">
                <div className="w-12 h-12 bg-success/20 rounded-lg flex items-center justify-center mx-auto mb-2">
                  <Sun className="h-6 w-6 text-success" />
                </div>
                <p className="text-2xl font-bold text-success" data-testid="solar-efficiency">
                  {systemStatus?.solar}%
                </p>
                <p className="text-xs text-muted-foreground">Solar Efficiency</p>
              </div>
              
              <div className="text-center p-4 bg-success/10 rounded-lg">
                <div className="w-12 h-12 bg-success/20 rounded-lg flex items-center justify-center mx-auto mb-2">
                  <Wifi className="h-6 w-6 text-success" />
                </div>
                <p className="text-2xl font-bold text-success" data-testid="connectivity">
                  {systemStatus?.connectivity}%
                </p>
                <p className="text-xs text-muted-foreground">Connectivity</p>
              </div>
              
              <div className="text-center p-4 bg-warning/10 rounded-lg">
                <div className="w-12 h-12 bg-warning/20 rounded-lg flex items-center justify-center mx-auto mb-2">
                  <Wrench className="h-6 w-6 text-warning" />
                </div>
                <p className="text-2xl font-bold text-warning" data-testid="maintenance-days">7</p>
                <p className="text-xs text-muted-foreground">Days Since Maintenance</p>
              </div>
            </div>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
        >
          <Card className="p-6">
            <h2 className="text-lg font-semibold text-foreground mb-6">IoT Platform Connections</h2>
            
            <div className="space-y-4">
              {iotPlatforms.map((platform, index) => {
                const statusStyle = getStatusColor(platform.status);
                return (
                  <motion.div
                    key={platform.name}
                    className={`flex items-center justify-between p-3 border rounded-lg ${statusStyle.bg}`}
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.1 }}
                    data-testid={`iot-platform-${platform.initials.toLowerCase()}`}
                  >
                    <div className="flex items-center space-x-3">
                      <div className={`w-8 h-8 ${platform.color} rounded flex items-center justify-center text-xs font-bold text-white`}>
                        {platform.initials}
                      </div>
                      <span className="text-sm font-medium text-foreground">{platform.name}</span>
                    </div>
                    
                    <div className="flex items-center space-x-2">
                      <div className={`w-2 h-2 ${statusStyle.dot} rounded-full`} />
                      <span className={`text-xs ${statusStyle.text} capitalize`}>
                        {platform.status}
                      </span>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </Card>
        </motion.div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.4 }}
      >
        <Card className="p-6">
          <h2 className="text-lg font-semibold text-foreground mb-6">System Settings</h2>
          
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div>
              <h3 className="text-sm font-medium text-foreground mb-4">Appearance</h3>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label htmlFor="theme" className="text-sm text-muted-foreground">Theme</Label>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                    data-testid="button-toggle-theme"
                  >
                    {theme === "dark" ? "Dark" : "Light"}
                  </Button>
                </div>
                
                <div className="flex items-center justify-between">
                  <Label htmlFor="language" className="text-sm text-muted-foreground">Language</Label>
                  <Select defaultValue="english">
                    <SelectTrigger className="w-24 h-8 text-xs" data-testid="select-language">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="english">English</SelectItem>
                      <SelectItem value="hindi">Hindi</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-medium text-foreground mb-4">Notifications</h3>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label htmlFor="email-alerts" className="text-sm text-muted-foreground">Email Alerts</Label>
                  <Checkbox 
                    id="email-alerts" 
                    defaultChecked 
                    data-testid="checkbox-email-alerts"
                  />
                </div>
                
                <div className="flex items-center justify-between">
                  <Label htmlFor="sms-notifications" className="text-sm text-muted-foreground">SMS Notifications</Label>
                  <Checkbox 
                    id="sms-notifications" 
                    defaultChecked 
                    data-testid="checkbox-sms-notifications"
                  />
                </div>
                
                <div className="flex items-center justify-between">
                  <Label htmlFor="sound-alerts" className="text-sm text-muted-foreground">Sound Alerts</Label>
                  <Checkbox 
                    id="sound-alerts"
                    data-testid="checkbox-sound-alerts"
                  />
                </div>
              </div>
            </div>
            
            <div>
              <h3 className="text-sm font-medium text-foreground mb-4">Security</h3>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label htmlFor="two-factor" className="text-sm text-muted-foreground">Two-Factor Auth</Label>
                  <Checkbox 
                    id="two-factor" 
                    defaultChecked
                    data-testid="checkbox-two-factor"
                  />
                </div>
                
                <div className="flex items-center justify-between">
                  <Label htmlFor="auto-lock" className="text-sm text-muted-foreground">Auto-Lock Screen</Label>
                  <Checkbox 
                    id="auto-lock" 
                    defaultChecked
                    data-testid="checkbox-auto-lock"
                  />
                </div>
                
                <div className="flex items-center justify-between">
                  <Label htmlFor="wildlife-protection" className="text-sm text-muted-foreground">Wildlife Protection</Label>
                  <Checkbox 
                    id="wildlife-protection" 
                    defaultChecked
                    data-testid="checkbox-wildlife-protection"
                  />
                </div>
              </div>
            </div>
          </div>
          
          <div className="mt-8 pt-6 border-t border-border">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-medium text-foreground">Maintenance Mode</h3>
                <p className="text-xs text-muted-foreground">Temporarily disable all monitoring functions</p>
              </div>
              <Button 
                variant="secondary"
                className="bg-warning text-warning-foreground hover:bg-warning/90"
                data-testid="button-maintenance-mode"
              >
                Enable
              </Button>
            </div>
          </div>
        </Card>
      </motion.div>
    </div>
  );
}
