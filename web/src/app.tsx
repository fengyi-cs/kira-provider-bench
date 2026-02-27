import { Router, Route, route } from 'preact-router';
import { Layout } from './components/Layout';
import { TestPage } from './pages/TestPage';
import { ChannelsPage } from './pages/ChannelsPage';
import { TrendsPage } from './pages/TrendsPage';
import './app.css';

export function App() {
  return (
    <Layout>
      <Router>
        <Route path="/" component={function() {
          if (typeof window !== 'undefined') {
            setTimeout(() => route('/test', true), 0);
          }
          return null;
        }} />
        <Route path="/test" component={TestPage} />
        <Route path="/channels" component={ChannelsPage} />
        <Route path="/trends" component={TrendsPage} />
      </Router>
    </Layout>
  );
}
