import React from "react";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { LucideIcon } from "lucide-react";

interface StatusCardProps {
  title: string;
  value: string;
  status: string;
  icon: LucideIcon;
  progress: number;
  statusColor: string;
  delay?: number;
}

export default function StatusCard({ 
  title, 
  value, 
  status, 
  icon: Icon, 
  progress, 
  statusColor,
  delay = 0 
}: StatusCardProps) {
  const getStatusColorClass = (color: string) => {
    switch(color) {
      case 'success': return 'bg-success text-success';
      case 'warning': return 'bg-warning text-warning';
      case 'destructive': return 'bg-destructive text-destructive';
      default: return 'bg-success text-success';
    }
  };

  const getProgressColorClass = (color: string) => {
    switch(color) {
      case 'success': return 'bg-success';
      case 'warning': return 'bg-warning';
      case 'destructive': return 'bg-destructive animate-pulse';
      default: return 'bg-success';
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay }}
      whileHover={{ y: -4 }}
    >
      <Card className="p-6 status-indicator border-border">
        <div className="flex items-center justify-between mb-4">
          <div className={`w-12 h-12 ${getStatusColorClass(statusColor)}/10 rounded-lg flex items-center justify-center`}>
            <Icon className={`h-6 w-6 ${getStatusColorClass(statusColor).split(' ')[1]}`} />
          </div>
          <div className="text-right">
            <p className="text-2xl font-bold text-foreground" data-testid={`status-value-${title.toLowerCase().replace(/\s+/g, '-')}`}>
              {value}
            </p>
            <p className={`text-xs ${getStatusColorClass(statusColor).split(' ')[1]}`}>
              {status}
            </p>
          </div>
        </div>
        
        <h3 className="text-sm font-medium text-muted-foreground mb-2">{title}</h3>
        
        <div className="bg-muted rounded-full h-2">
          <motion.div 
            className={`h-2 rounded-full ${getProgressColorClass(statusColor)}`}
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 1, delay: delay + 0.2 }}
          />
        </div>
      </Card>
    </motion.div>
  );
}
