import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useSystemStatus } from "@/hooks/use-mock-data";
import { getTimeAgo } from "@/lib/mock-data";
import { MapPin, Zap, Shield, Eye, RotateCcw, Maximize2, Activity } from "lucide-react";

export default function FenceMap() {
  const [activeFilter, setActiveFilter] = useState("all");
  const [selectedIntruder, setSelectedIntruder] = useState<number | null>(null);
  const [mapView, setMapView] = useState<"standard" | "thermal" | "night">("standard");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const { data: systemStatus } = useSystemStatus();

  const filters = [
    { id: "all", label: "All Events", count: 12, color: "bg-primary" },
    { id: "human", label: "Human", count: 3, color: "bg-destructive" },
    { id: "animal", label: "Animal", count: 7, color: "bg-warning" },
    { id: "vehicle", label: "Vehicle", count: 2, color: "bg-success" },
  ];

  const intruders = [
    { 
      id: 1, 
      type: "human", 
      severity: "critical", 
      position: { top: "16%", left: "20%" },
      description: "Unauthorized personnel detected",
      time: "2 min ago",
      sector: "A-3"
    },
    { 
      id: 2, 
      type: "animal", 
      severity: "warning", 
      position: { top: "32%", right: "24%" },
      description: "Large animal movement",
      time: "8 min ago",
      sector: "B-1"
    },
    { 
      id: 3, 
      type: "vehicle", 
      severity: "normal", 
      position: { bottom: "20%", left: "32%" },
      description: "Authorized patrol vehicle",
      time: "15 min ago",
      sector: "C-4"
    },
    { 
      id: 4, 
      type: "human", 
      severity: "critical", 
      position: { top: "45%", left: "65%" },
      description: "Fence tampering attempt",
      time: "32 min ago",
      sector: "B-7"
    },
    { 
      id: 5, 
      type: "animal", 
      severity: "warning", 
      position: { bottom: "35%", right: "15%" },
      description: "Wildlife corridor breach",
      time: "1 hr ago",
      sector: "D-2"
    }
  ];

  const fenceNodes = [
    { id: 1, position: { top: "10%", left: "25%" }, status: "active", voltage: "12.4V" },
    { id: 2, position: { top: "10%", right: "25%" }, status: "active", voltage: "12.1V" },
    { id: 3, position: { bottom: "10%", left: "25%" }, status: "maintenance", voltage: "0V" },
    { id: 4, position: { bottom: "10%", right: "25%" }, status: "active", voltage: "11.8V" },
    { id: 5, position: { top: "50%", left: "10%" }, status: "active", voltage: "12.3V" },
    { id: 6, position: { top: "50%", right: "10%" }, status: "warning", voltage: "10.2V" },
  ];

  const getSeverityColor = (severity: string) => {
    switch(severity) {
      case 'critical': return 'bg-destructive';
      case 'warning': return 'bg-warning';
      case 'normal': return 'bg-success';
      default: return 'bg-success';
    }
  };

  const getNodeStatusColor = (status: string) => {
    switch(status) {
      case 'active': return 'bg-success';
      case 'warning': return 'bg-warning';
      case 'maintenance': return 'bg-muted-foreground';
      default: return 'bg-muted-foreground';
    }
  };

  const getMapBackground = () => {
    switch(mapView) {
      case 'thermal':
        return ' ';
      case 'night':
        return ' ';
      default:
        return ' ';
    }
  };

  const filteredIntruders = intruders.filter(intruder => 
    activeFilter === "all" || intruder.type === activeFilter
  );

  return (
    <Card className={`p-6 ${isFullscreen ? 'fixed inset-4 z-50 bg-background' : ''}`}>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center space-x-4">
          <h2 className="text-lg font-semibold text-foreground">Enhanced Perimeter Map</h2>
          <Badge variant="outline" className="text-xs">
            <Activity className="w-3 h-3 mr-1" />
            Live View
          </Badge>
        </div>
        
        <div className="flex items-center space-x-2">
          <div className="flex items-center space-x-1 mr-4">
            {[
              { id: "standard", label: "Standard" },
              { id: "thermal", label: "Thermal" },
              { id: "night", label: "Night" }
            ].map((view) => (
              <Button
                key={view.id}
                variant={mapView === view.id ? "default" : "ghost"}
                size="sm"
                onClick={() => setMapView(view.id as any)}
                className="text-xs px-2 py-1"
                data-testid={`view-${view.id}`}
              >
                {view.label}
              </Button>
            ))}
          </div>

          {filters.map((filter) => (
            <Tooltip key={filter.id}>
              <TooltipTrigger asChild>
                <Button
                  variant={activeFilter === filter.id ? "default" : "ghost"}
                  size="sm"
                  onClick={() => setActiveFilter(filter.id)}
                  className={`px-3 py-1 text-xs relative ${
                    activeFilter === filter.id 
                      ? "bg-primary text-primary-foreground" 
                      : "text-muted-foreground hover:bg-accent"
                  }`}
                  data-testid={`filter-${filter.id}`}
                >
                  {filter.label}
                  <Badge 
                    variant="secondary" 
                    className="ml-1 px-1 py-0 text-xs min-w-[18px] h-4"
                  >
                    {filter.count}
                  </Badge>
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>{filter.count} {filter.label.toLowerCase()} detected</p>
              </TooltipContent>
            </Tooltip>
          ))}
          
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="p-2"
            data-testid="toggle-fullscreen"
          >
            <Maximize2 className="h-4 w-4" />
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="p-2"
            data-testid="refresh-map"
          >
            <RotateCcw className="h-4 w-4" />
          </Button>
        </div>
      </div>
      
      <div className={`relative bg-muted rounded-lg ${isFullscreen ? 'h-[calc(100vh-200px)]' : 'h-96'} grid-pattern overflow-hidden`}>
        <motion.img 
          key={mapView}
          src={getMapBackground()}
          alt={`${mapView} view of industrial perimeter security`}
          className="absolute inset-0 w-full h-full object-cover opacity-40"
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.4 }}
          transition={{ duration: 0.5 }}
        />
        
        <div className="absolute inset-0 border-2 border-primary/60 rounded-lg">
          <div className="absolute inset-0 border border-primary/30 rounded-lg animate-pulse" />
        </div>
        
        <svg className="absolute inset-0 w-full h-full pointer-events-none">
          <motion.line
            x1="10%" y1="25%" x2="90%" y2="25%"
            stroke="hsl(var(--primary))" strokeWidth="2" strokeOpacity="0.6"
            strokeDasharray="5,5"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 2, delay: 0.5 }}
          />
          <motion.line
            x1="10%" y1="75%" x2="90%" y2="75%"
            stroke="hsl(var(--primary))" strokeWidth="2" strokeOpacity="0.6"
            strokeDasharray="5,5"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 2, delay: 0.7 }}
          />
          <motion.line
            x1="25%" y1="10%" x2="25%" y2="90%"
            stroke="hsl(var(--primary))" strokeWidth="2" strokeOpacity="0.6"
            strokeDasharray="5,5"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 2, delay: 0.9 }}
          />
          <motion.line
            x1="75%" y1="10%" x2="75%" y2="90%"
            stroke="hsl(var(--primary))" strokeWidth="2" strokeOpacity="0.6"
            strokeDasharray="5,5"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 2, delay: 1.1 }}
          />
        </svg>

        {fenceNodes.map((node, index) => (
          <Tooltip key={node.id}>
            <TooltipTrigger asChild>
              <motion.div
                className={`absolute w-3 h-3 ${getNodeStatusColor(node.status)} rounded-full border-2 border-background cursor-pointer`}
                style={node.position}
                initial={{ scale: 0, rotate: 180 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ delay: index * 0.1, type: "spring" }}
                whileHover={{ scale: 1.5 }}
                data-testid={`fence-node-${node.id}`}
              >
                <Zap className="w-2 h-2 text-background absolute -top-0.5 -left-0.5" />
                {node.status === 'active' && (
                  <div className="absolute inset-0 bg-success rounded-full animate-ping opacity-75" />
                )}
              </motion.div>
            </TooltipTrigger>
            <TooltipContent>
              <p>Node {node.id}: {node.voltage}</p>
              <p className="capitalize">Status: {node.status}</p>
            </TooltipContent>
          </Tooltip>
        ))}
        
        <AnimatePresence>
          {filteredIntruders.map((intruder, index) => (
            <Tooltip key={intruder.id}>
              <TooltipTrigger asChild>
                <motion.div
                  className={`absolute cursor-pointer ${
                    selectedIntruder === intruder.id ? 'z-20' : 'z-10'
                  }`}
                  style={intruder.position}
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0, opacity: 0 }}
                  transition={{ delay: index * 0.2, type: "spring" }}
                  onClick={() => setSelectedIntruder(
                    selectedIntruder === intruder.id ? null : intruder.id
                  )}
                  whileHover={{ scale: 1.2 }}
                  data-testid={`intruder-marker-${intruder.id}`}
                >
                  <div className={`w-4 h-4 ${getSeverityColor(intruder.severity)} rounded-full flex items-center justify-center ${
                    intruder.severity === 'critical' ? 'animate-bounce' : ''
                  }`}>
                    <MapPin className="w-3 h-3 text-white" />
                  </div>
                  
                  <div className={`absolute inset-0 ${getSeverityColor(intruder.severity)} rounded-full animate-ping opacity-50`} />
                 
                  {intruder.severity === 'critical' && (
                    <div className="absolute -inset-4 border-2 border-destructive rounded-full animate-ping opacity-30" />
                  )}
                </motion.div>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">
                <div className="space-y-1">
                  <p className="font-semibold">{intruder.description}</p>
                  <p className="text-xs">Sector: {intruder.sector}</p>
                  <p className="text-xs">Time: {intruder.time}</p>
                  <Badge variant={intruder.severity as any} className="text-xs">
                    {intruder.severity.toUpperCase()}
                  </Badge>
                </div>
              </TooltipContent>
            </Tooltip>
          ))}
        </AnimatePresence>

        {[
          { name: "Sector A", position: "top-4 left-4", status: "active" },
          { name: "Sector B", position: "top-4 right-4", status: "warning" },
          { name: "Sector C", position: "bottom-4 left-4", status: "maintenance" },
          { name: "Sector D", position: "bottom-4 right-4", status: "active" }
        ].map((sector, index) => (
          <motion.div
            key={sector.name}
            className={`absolute ${sector.position} bg-card/95 backdrop-blur px-3 py-2 rounded-lg border shadow-lg`}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 1.5 + index * 0.1 }}
          >
            <div className="flex items-center space-x-2">
              <div className={`w-2 h-2 ${getNodeStatusColor(sector.status)} rounded-full`} />
              <span className="text-xs font-medium text-foreground">{sector.name}</span>
            </div>
          </motion.div>
        ))}

        <svg className="absolute inset-0 w-full h-full pointer-events-none opacity-40">
          <motion.path
            d="M 10% 50% Q 50% 20% 90% 50% Q 50% 80% 10% 50%"
            fill="none"
            stroke="hsl(var(--success))"
            strokeWidth="2"
            strokeDasharray="8,8"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 4, delay: 2, repeat: Infinity }}
          />
        </svg>
      </div>
      
      <div className="flex items-center justify-between mt-4 p-4 bg-accent/50 rounded-lg">
        <div className="flex items-center space-x-6 text-xs">
          <span className="flex items-center space-x-2">
            <Shield className="w-4 h-4 text-success" />
            <span>Last updated: <span data-testid="last-update" className="font-medium">
              {systemStatus?.lastUpdate ? getTimeAgo(systemStatus.lastUpdate) : 'Loading...'}
            </span></span>
          </span>
          <span className="flex items-center space-x-2">
            <Eye className="w-4 h-4 text-primary" />
            <span>View: <span className="font-medium capitalize">{mapView}</span></span>
          </span>
        </div>
        
        <div className="flex items-center space-x-6">
          <div className="flex items-center space-x-4 text-xs">
            <div className="flex items-center space-x-1">
              <div className="w-2 h-2 bg-destructive rounded-full animate-pulse" />
              <span>Critical</span>
            </div>
            <div className="flex items-center space-x-1">
              <div className="w-2 h-2 bg-warning rounded-full" />
              <span>Warning</span>
            </div>
            <div className="flex items-center space-x-1">
              <div className="w-2 h-2 bg-success rounded-full" />
              <span>Normal</span>
            </div>
            <div className="flex items-center space-x-1">
              <div className="w-2 h-2 bg-muted-foreground rounded-full" />
              <span>Offline</span>
            </div>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {selectedIntruder && (
          <motion.div
            className="mt-4 p-4 bg-card border border-border rounded-lg"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3 }}
          >
            {(() => {
              const incident = intruders.find(i => i.id === selectedIntruder);
              if (!incident) return null;
              return (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-foreground">Incident Details</h3>
                    <Badge variant={incident.severity as any}>
                      {incident.severity.toUpperCase()}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-muted-foreground">Type:</p>
                      <p className="font-medium capitalize">{incident.type}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Sector:</p>
                      <p className="font-medium">{incident.sector}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Time:</p>
                      <p className="font-medium">{incident.time}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Status:</p>
                      <p className="font-medium text-warning">Under Investigation</p>
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground">{incident.description}</p>
                  <div className="flex space-x-2">
                    <Button size="sm" variant="default">
                      Investigate
                    </Button>
                    <Button size="sm" variant="outline">
                      Dispatch Unit
                    </Button>
                    <Button size="sm" variant="ghost">
                      Mark Resolved
                    </Button>
                  </div>
                </div>
              );
            })()}
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}
