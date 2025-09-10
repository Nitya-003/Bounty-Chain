import React, { useState } from "react";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { useCommunityMessages } from "@/hooks/use-mock-data";
import { getTimeAgo } from "@/lib/mock-data";
import { Send, FileText, BarChart, AlertCircle, Download } from "lucide-react";

export default function CommunityAlerts() {
  const { data: messages = [], isLoading } = useCommunityMessages();
  const [newMessage, setNewMessage] = useState("");
  const [activeLanguage, setActiveLanguage] = useState("english");

  const getAvatarInitials = (sender: string) => {
    return sender.split(' ').map(word => word[0]).join('').toUpperCase().slice(0, 2);
  };

  const getAvatarColor = (sender: string) => {
    const colors = ['bg-primary', 'bg-success', 'bg-warning', 'bg-destructive'];
    const index = sender.length % colors.length;
    return colors[index];
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim()) return;
    setNewMessage("");
  };

  const communityStats = {
    activeMembers: 47,
    messagesToday: 23,
    alertsShared: 8,
    responseTime: "< 5min"
  };

  if (isLoading) {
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
              <h2 className="text-lg font-semibold text-foreground">Community Alerts</h2>
              <div className="flex items-center space-x-2">
                <Button
                  variant={activeLanguage === "english" ? "default" : "ghost"}
                  size="sm"
                  onClick={() => setActiveLanguage("english")}
                  className={activeLanguage === "english" ? "" : "text-muted-foreground hover:bg-accent"}
                  data-testid="lang-english"
                >
                  English
                </Button>
                <Button
                  variant={activeLanguage === "hindi" ? "default" : "ghost"}
                  size="sm"
                  onClick={() => setActiveLanguage("hindi")}
                  className="text-muted-foreground hover:bg-accent"
                  data-testid="lang-hindi"
                >
                  Hindi
                </Button>
              </div>
            </div>
            
            <div className="space-y-4 max-h-96 overflow-y-auto mb-4" data-testid="community-messages">
              {messages.map((message, index) => (
                <motion.div
                  key={message.id}
                  className="flex items-start space-x-3 p-4 bg-accent/50 rounded-lg"
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.1 }}
                  data-testid={`message-${message.id}`}
                >
                  <Avatar>
                    <AvatarImage className="w-8 h-8" />
                    <AvatarFallback>{getAvatarInitials(message.sender)}</AvatarFallback>
                  </Avatar>
                  
                  <div className="flex-1">
                    <div className="flex items-center space-x-2 mb-1">
                      <span className="text-sm font-medium text-foreground">{message.sender}</span>
                      <span className="text-xs text-muted-foreground">
                        {message.timestamp ? getTimeAgo(message.timestamp) : 'Unknown time'}
                      </span>
                      <div className={`w-1 h-1 rounded-full ${
                        message.priority === 'high' 
                          ? 'bg-destructive animate-pulse' 
                          : 'bg-success'
                      }`} />
                    </div>
                    
                    <p className="text-sm text-foreground mb-2">{message.message}</p>
                    
                    {message.priority === 'high' && (
                      <div className="flex items-center space-x-2">
                        <Button 
                          variant="link" 
                          size="sm" 
                          className="text-xs text-primary hover:underline p-0 h-auto"
                          data-testid={`reply-${message.id}`}
                        >
                          Reply
                        </Button>
                        <Button 
                          variant="link" 
                          size="sm" 
                          className="text-xs text-muted-foreground hover:text-foreground p-0 h-auto"
                          data-testid={`share-${message.id}`}
                        >
                          Share
                        </Button>
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}
            </div>
            
            <form onSubmit={handleSendMessage} className="flex items-center space-x-2">
              <Input
                type="text"
                placeholder="Type a message..."
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                className="flex-1"
                data-testid="input-message"
              />
              <Button 
                type="submit" 
                size="sm"
                disabled={!newMessage.trim()}
                data-testid="button-send"
              >
                <Send className="h-4 w-4" />
              </Button>
            </form>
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
            <h3 className="text-lg font-semibold text-foreground mb-4">Generate Reports</h3>
            
            <div className="space-y-4">
              <Button
                variant="outline"
                className="w-full flex items-center justify-between p-3 h-auto"
                data-testid="report-security-summary"
              >
                <div className="flex items-center space-x-3">
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm text-foreground">Security Summary</span>
                </div>
                <Download className="h-4 w-4 text-muted-foreground" />
              </Button>
              
              <Button
                variant="outline"
                className="w-full flex items-center justify-between p-3 h-auto"
                data-testid="report-analytics"
              >
                <div className="flex items-center space-x-3">
                  <BarChart className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm text-foreground">Analytics Report</span>
                </div>
                <Download className="h-4 w-4 text-muted-foreground" />
              </Button>
              
              <Button
                variant="outline"
                className="w-full flex items-center justify-between p-3 h-auto"
                data-testid="report-incident-log"
              >
                <div className="flex items-center space-x-3">
                  <AlertCircle className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm text-foreground">Incident Log</span>
                </div>
                <Download className="h-4 w-4 text-muted-foreground" />
              </Button>
            </div>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.4 }}
        >
          <Card className="p-6">
            <h3 className="text-lg font-semibold text-foreground mb-4">Community Stats</h3>
            
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Active Members</span>
                <span className="text-sm font-medium text-foreground" data-testid="active-members">
                  {communityStats.activeMembers}
                </span>
              </div>
              
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Messages Today</span>
                <span className="text-sm font-medium text-foreground" data-testid="messages-today">
                  {communityStats.messagesToday}
                </span>
              </div>
              
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Alerts Shared</span>
                <span className="text-sm font-medium text-foreground" data-testid="alerts-shared">
                  {communityStats.alertsShared}
                </span>
              </div>
              
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Response Time</span>
                <span className="text-sm font-medium text-success" data-testid="response-time">
                  {communityStats.responseTime}
                </span>
              </div>
            </div>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
