import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import Home from './pages/Home';
import PackageDetail from './pages/PackageDetail';
import Leaderboard from './pages/Leaderboard';
import Watchlist from './pages/Watchlist';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="package/:registry/*" element={<PackageDetail />} />
          <Route path="leaderboard" element={<Leaderboard />} />
          <Route path="watchlist" element={<Watchlist />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
