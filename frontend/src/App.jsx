// src/App.jsx
import React, { useState, useEffect } from 'react';
import GlobeCanvas from './components/GlobeCanvas';
import { propagateSatellite, getLookAngles } from './utils/satelliteMath';
import { Globe, Radio, Search, Navigation } from 'lucide-react';

const CATEGORIES = [
  { id: 'stations', name: 'Space Stations' },
  { id: 'starlink', name: 'SpaceX Starlink' },
  { id: 'weather', name: 'Weather / Climate' },
  { id: 'galileo', name: 'ESA Galileo' },
  { id: 'science', name: 'Scientific / Research' },
  { id: 'beidou', name: 'CNSA BeiDou' }
];

export default function App() {
  const [satellites, setSatellites] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState('stations');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSat, setSelectedSat] = useState(null);
  const [liveTelemetry, setLiveTelemetry] = useState(null);

  // Ground Observer state parameters (Defaulting to Hack Club HQ in Windsor, VT)
  const [observerLat, setObserverLat] = useState(44.3);
  const [observerLon, setObserverLon] = useState(-72.1);
  const [lookAngles, setLookAngles] = useState(null);

  // Fetch satellite records from the backend proxy
  useEffect(() => {
    async function loadSatellites() {
      try {
        // Automatically uses localhost in dev, and relative path in production
        const apiBase = import.meta.env.DEV ? 'http://localhost:5000' : '';
        const res = await fetch(`${apiBase}/api/satellites?group=${selectedGroup}`);
        
        const data = await res.json();
        console.log("Loaded satellites array:", data);
        setSatellites(data);
        if (data.length > 0) {
          setSelectedSat(data[0]); // Default inspect the first entity
        } else {
          setSelectedSat(null);
        }
      } catch (err) {
        console.error("Error connecting to Express server:", err);
      }
    }
    loadSatellites();
  }, [selectedGroup]);

  // Real-time telemetric loop (1 second ticks)
  useEffect(() => {
    if (!selectedSat) {
      setLiveTelemetry(null);
      setLookAngles(null);
      return;
    }

    const interval = setInterval(() => {
      const position = propagateSatellite(selectedSat.tle1, selectedSat.tle2, new Date());
      setLiveTelemetry(position);

      // Compute look angles for current observer configuration
      const angles = getLookAngles(
        selectedSat.tle1, 
        selectedSat.tle2, 
        parseFloat(observerLat) || 0, 
        parseFloat(observerLon) || 0
      );
      setLookAngles(angles);
    }, 1000);

    return () => clearInterval(interval);
  }, [selectedSat, observerLat, observerLon]);

  const filteredSatellites = satellites.filter(sat =>
    sat.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="flex flex-col lg:flex-row h-screen w-screen bg-gray-950 text-gray-100 overflow-hidden font-sans">
      
      {/* LEFT SIDE PANEL: Navigation, Agency filters, and list */}
      <div className="w-full lg:w-80 bg-gray-900 border-r border-gray-800 flex flex-col h-1/3 lg:h-full shrink-0">
        <div className="p-4 border-b border-gray-800">
          <div className="flex items-center gap-2 mb-2">
            <Globe className="w-6 h-6 text-indigo-400" />
            <h1 className="text-lg font-bold tracking-tight">OrbitMap UI</h1>
          </div>
          <p className="text-xs text-gray-400">Inter-Agency & Private Tracking Hub</p>
        </div>

        {/* CelesTrak / Space Agency Catalog filter list */}
        <div className="p-3 border-b border-gray-800">
          <label className="text-xs uppercase font-semibold text-gray-400 tracking-wider">Catalog Groups</label>
          <div className="grid grid-cols-2 gap-1.5 mt-2">
            {CATEGORIES.map(cat => (
              <button
                key={cat.id}
                onClick={() => setSelectedGroup(cat.id)}
                className={`py-1.5 px-2 text-xs font-medium rounded text-left transition ${
                  selectedGroup === cat.id 
                    ? 'bg-indigo-600 text-white' 
                    : 'bg-gray-800 hover:bg-gray-700 text-gray-300'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* Searching tool inside groups */}
        <div className="p-3 border-b border-gray-800">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-400" />
            <label htmlFor="search-input" className="sr-only">Search Satellites</label>
            <input
              id="search-input"
              name="search-input"
              type="text"
              placeholder="Search group..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-gray-950 border border-gray-800 rounded pl-8 pr-3 py-2 text-xs focus:ring-1 focus:ring-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Scrolled list of items */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filteredSatellites.map(sat => (
            <button
              key={sat.id}
              onClick={() => setSelectedSat(sat)}
              className={`w-full text-left p-2 rounded text-xs transition flex justify-between items-center ${
                selectedSat?.id === sat.id ? 'bg-indigo-950 border border-indigo-700' : 'hover:bg-gray-800'
              }`}
            >
              <div>
                <div className="font-semibold">{sat.name}</div>
                <div className="text-gray-500 text-[10px]">NORAD #{sat.id}</div>
              </div>
              <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                sat.type === 'Private' ? 'bg-pink-950 text-pink-400' : 'bg-emerald-950 text-emerald-400'
              }`}>
                {sat.agency}
              </span>
            </button>
          ))}
          {filteredSatellites.length === 0 && (
            <div className="text-xs text-gray-500 italic p-4 text-center">No satellites active in this selection.</div>
          )}
        </div>
      </div>

      {/* MIDDLE SECTION: 3D Visualization Canvas */}
      <div className="flex-1 relative h-1/3 lg:h-full border-b lg:border-b-0 lg:border-r border-gray-800">
        <GlobeCanvas 
          satellites={filteredSatellites}
          selectedSatellite={selectedSat}
          onSelectSatellite={setSelectedSat}
          observerLat={parseFloat(observerLat) || 0}
          observerLon={parseFloat(observerLon) || 0}
        />
        
        {/* Helper instructions overlaid on canvas */}
        <div className="absolute top-4 left-4 pointer-events-none bg-gray-900/80 backdrop-blur border border-gray-800 p-3 rounded-lg text-xs max-w-xs">
          <p className="font-semibold text-gray-200">Interactive Controls</p>
          <ul className="text-gray-400 mt-1 space-y-0.5 list-disc pl-4">
            <li>Left Click + Drag: Rotate Earth</li>
            <li>Right Click + Drag: Pan Camera</li>
            <li>Scroll: Zoom In/Out</li>
            <li>Click Satellite Point: Inspect</li>
          </ul>
        </div>
      </div>

      {/* RIGHT PANEL: Live Telemetric Readings & Pass Predictions */}
      <div className="w-full lg:w-96 bg-gray-900 flex flex-col h-1/3 lg:h-full overflow-y-auto">
        {selectedSat ? (
          <div className="p-4 space-y-6">
            
            {/* Metadata Title Panel */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest">{selectedSat.agency} ({selectedSat.type})</span>
                <span className="text-xs text-gray-500 font-mono">COSPAR: {selectedSat.cospar}</span>
              </div>
              <h2 className="text-xl font-bold tracking-tight text-white">{selectedSat.name}</h2>
              <p className="text-xs text-gray-400 mt-1">NORAD Catalog Number: {selectedSat.id}</p>
            </div>

            {/* Live Telemetry Display */}
            <div className="bg-gray-950 p-4 rounded-lg border border-gray-800 space-y-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400 flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-400 animate-pulse" /> Live Telemetry
              </h3>

              {liveTelemetry ? (
                <div className="grid grid-cols-2 gap-3 font-mono text-xs">
                  <div>
                    <span className="block text-[10px] text-gray-500 uppercase">Latitude</span>
                    <span className="text-white">{liveTelemetry.latDeg.toFixed(4)}°</span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-gray-500 uppercase">Longitude</span>
                    <span className="text-white">{liveTelemetry.lonDeg.toFixed(4)}°</span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-gray-500 uppercase">Altitude</span>
                    <span className="text-white">{liveTelemetry.altKm.toFixed(1)} km</span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-gray-500 uppercase">Orbital Speed</span>
                    <span className="text-white">{(liveTelemetry.speedKms * 3600).toLocaleString(undefined, { maximumFractionDigits: 0 })} km/h</span>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-gray-500 italic">Calculating orbit coordinates...</div>
              )}
            </div>

            {/* Local Overhead Pass Predictor */}
            <div className="bg-gray-950 p-4 rounded-lg border border-gray-800 space-y-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400 flex items-center gap-2">
                <Navigation className="w-4 h-4 text-indigo-400" /> Pass Observer Station
              </h3>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label htmlFor="observer-lat" className="block text-[10px] text-gray-500 uppercase mb-1">Station Lat</label>
                  <input
                    id="observer-lat"
                    name="observer-lat"
                    type="number"
                    step="0.01"
                    value={observerLat}
                    onChange={(e) => setObserverLat(e.target.value)}
                    className="w-full bg-gray-900 border border-gray-800 rounded p-1.5 font-mono text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label htmlFor="observer-lon" className="block text-[10px] text-gray-500 uppercase mb-1">Station Lon</label>
                  <input
                    id="observer-lon"
                    name="observer-lon"
                    type="number"
                    step="0.01"
                    value={observerLon}
                    onChange={(e) => setObserverLon(e.target.value)}
                    className="w-full bg-gray-900 border border-gray-800 rounded p-1.5 font-mono text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Look Angle Calculations */}
              {lookAngles ? (
                <div className="border-t border-gray-800 pt-3 mt-3 space-y-3 text-xs font-mono">
                  <div className="flex justify-between items-center">
                    <span className="text-gray-400">Overhead Status:</span>
                    {lookAngles.visible ? (
                      <span className="bg-emerald-950 text-emerald-400 text-[10px] px-2 py-0.5 rounded font-bold animate-pulse">VISIBLE</span>
                    ) : (
                      <span className="bg-gray-800 text-gray-400 text-[10px] px-2 py-0.5 rounded font-bold">BELOW HORIZON</span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-1 text-[11px] text-center">
                    <div className="bg-gray-900 p-2 rounded">
                      <span className="block text-[9px] text-gray-500 uppercase mb-0.5">Azimuth</span>
                      <span className="text-white">{lookAngles.azimuth}°</span>
                    </div>
                    <div className="bg-gray-900 p-2 rounded">
                      <span className="block text-[9px] text-gray-500 uppercase mb-0.5">Elevation</span>
                      <span className="text-white">{lookAngles.elevation}°</span>
                    </div>
                    <div className="bg-gray-900 p-2 rounded">
                      <span className="block text-[9px] text-gray-500 uppercase mb-0.5">Range</span>
                      <span className="text-white">{lookAngles.rangeKm} km</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-gray-500 italic border-t border-gray-800 pt-3">Resolving observer look-angles...</div>
              )}
            </div>

            {/* Standard TLE Raw Reference details */}
            <div className="bg-gray-950 p-3 rounded-lg border border-gray-800">
              <span className="text-[10px] font-semibold text-gray-500 uppercase tracking-widest block mb-2">Raw SGP4 Keystruct</span>
              <pre className="text-[9px] font-mono leading-relaxed text-gray-400 overflow-x-auto whitespace-pre">
                {selectedSat.tle1}<br />
                {selectedSat.tle2}
              </pre>
            </div>

          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center text-xs text-gray-500 italic p-4 text-center">
            Select a satellite to inspect live telemetry and look angles.
          </div>
        )}
      </div>

    </div>
  );
}