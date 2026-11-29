import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import CloudPOSGate from "./components/CloudPOSGate";
import ActivateDevice from "./pages/ActivateDevice";
import SuperAdmin, { LoginRoute } from "./pages/SuperAdmin";

function Router(){return <Switch><Route path="/" component={CloudPOSGate}/><Route path="/admin" component={CloudPOSGate}/><Route path="/activate" component={ActivateDevice}/><Route path="/login" component={LoginRoute}/><Route path="/superadmin" component={SuperAdmin}/><Route path="/404" component={NotFound}/><Route component={NotFound}/></Switch>;}
export default function App(){return <ErrorBoundary><ThemeProvider defaultTheme="light"><TooltipProvider><Toaster/><Router/></TooltipProvider></ThemeProvider></ErrorBoundary>;}
