import React from "react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { useTheme } from "@/components/theme-provider";
import { Search, Bell, Sun, Moon } from "lucide-react";

interface HeaderProps {
  title: string;
  subtitle: string;
}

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

export default function Header({ title, subtitle }: HeaderProps) {
  const { theme, setTheme } = useTheme();

  const toggleTheme = () => {
    setTheme(theme === "dark" ? "light" : "dark");
  };

  return (
    <header className="bg-card border-b border-border px-6 py-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{title}</h1>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>
        
        <div className="flex items-center space-x-4">
          <Button 
            variant="ghost" 
            size="sm" 
            className="p-2 text-muted-foreground hover:text-foreground hover:bg-accent"
            data-testid="button-search"
          >
            <Search className="h-4 w-4" />
          </Button>
          
          <Button 
            variant="ghost" 
            size="sm" 
            className="p-2 text-muted-foreground hover:text-foreground hover:bg-accent"
            data-testid="button-notifications"
          >
            <Bell className="h-4 w-4" />
          </Button>
          
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={toggleTheme}
            className="p-2 text-muted-foreground hover:text-foreground hover:bg-accent"
            data-testid="button-theme"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          
          <div className="w-px h-6 bg-border" />
          
          <div className="flex items-center space-x-2">
            <Avatar>
              <AvatarImage className="w-8 h-8" />
              <AvatarFallback>A</AvatarFallback>
            </Avatar>
            <span className="text-sm font-medium text-foreground">Admin User</span>
          </div>
        </div>
      </div>
    </header>
  );
}
