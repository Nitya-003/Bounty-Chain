import React from "react";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useIntrusionEvents } from "@/hooks/use-mock-data";
import { getTimeAgo } from "@/lib/mock-data";

export default function RecentEvents() {
  const { data: events = [], isLoading } = useIntrusionEvents();

  const getSeverityColor = (severity: string) => {
    switch(severity) {
      case 'critical': return 'destructive';
      case 'warning': return 'warning';
      case 'normal': return 'success';
      default: return 'secondary';
    }
  };

  const getSeverityDotColor = (severity: string) => {
    switch(severity) {
      case 'critical': return 'bg-destructive pulse-ring';
      case 'warning': return 'bg-warning';
      case 'normal': return 'bg-success';
      default: return 'bg-muted-foreground';
    }
  };

  if (isLoading) {
    return (
      <Card className="p-6">
        <h2 className="text-lg font-semibold text-foreground mb-6">Recent Events</h2>
        <div className="space-y-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="animate-pulse">
              <div className="h-4 bg-muted rounded w-3/4 mb-2" />
              <div className="h-3 bg-muted rounded w-1/2" />
            </div>
          ))}
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-6">
      <h2 className="text-lg font-semibold text-foreground mb-6">Recent Events</h2>
      
      <div className="space-y-4" data-testid="recent-events-list">
        {events.slice(0, 4).map((event, index) => (
          <motion.div
            key={event.id}
            className="flex items-start space-x-3"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: index * 0.1 }}
            data-testid={`event-${event.id}`}
          >
            <div className={`w-2 h-2 ${getSeverityDotColor(event.severity)} rounded-full mt-2`} />
            
            <div className="flex-1">
              <p className="text-sm font-medium text-foreground">
                {event.description}
              </p>
              <p className="text-xs text-muted-foreground">
                Sector {event.sector}, Zone {event.zone} • {event.timestamp ? getTimeAgo(event.timestamp) : 'Unknown time'}
              </p>
              
              <div className="mt-1 flex items-center space-x-2">
                <Badge 
                  variant={getSeverityColor(event.severity) as any}
                  className="text-xs"
                >
                  {event.severity === 'critical' ? 'High Priority' : 
                   event.severity === 'warning' ? 'Medium Priority' : 'Normal'}
                </Badge>
                
                {event.severity === 'critical' && (
                  <Button 
                    variant="link" 
                    size="sm" 
                    className="text-xs text-primary hover:underline p-0 h-auto"
                    data-testid={`view-details-${event.id}`}
                  >
                    View Details
                  </Button>
                )}
              </div>
            </div>
          </motion.div>
        ))}
      </div>
      
      <Button 
        variant="outline" 
        className="w-full mt-4"
        data-testid="view-all-events"
      >
        View All Events
      </Button>
    </Card>
  );
}
