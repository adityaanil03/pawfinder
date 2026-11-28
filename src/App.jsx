import { useEffect, useState } from 'react';
import './App.css';

const API_URL = "https://solitary-toad-9659pgw6wg95cx5p4-5000.app.github.dev";\n\n// Configure these with your Cloudinary account details.\nconst CLOUDINARY_CLOUD_NAME = "YOUR_CLOUD_NAME";\nconst CLOUDINARY_UPLOAD_PRESET = "YOUR_UNSIGNED_UPLOAD_PRESET";\n\nasync function uploadPetImage(file) {\n  if (!file) return "";\n  if (CLOUDINARY_CLOUD_NAME === "YOUR_CLOUD_NAME" || CLOUDINARY_UPLOAD_PRESET === "YOUR_UNSIGNED_UPLOAD_PRESET") {\n    throw new Error("Cloudinary is not configured yet. Set the cloud name and unsigned upload preset in src/App.jsx.");\n  }\n  const formData = new FormData();\n  formData.append("file", file);\n  formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);\n  const response = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`, { method: "POST", body: formData });\n  const result = await response.json();\n  if (!response.ok) throw new Error(result.error?.message || "Image upload failed");\n  return result.secure_url;\n}

// Load Leaflet from its public CDN without adding a package dependency.
function loadLeaflet() {
  return new Promise((resolve, reject) => {
    if (window.L) return resolve(window.L);
    if (!document.querySelector('link[data-leaflet-css]')) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      link.setAttribute('data-leaflet-css', 'true');
      document.head.appendChild(link);
    }
    const existing = document.querySelector('script[data-leaflet-js]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.L));
      existing.addEventListener('error', reject);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.async = true;
    script.setAttribute('data-leaflet-js', 'true');
    script.onload = () => resolve(window.L);
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

function LocationPicker({ onSelect }) {
  const [mapError, setMapError] = useState('');
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    let map;
    let marker;
    let cancelled = false;
    loadLeaflet().then((L) => {
      if (cancelled) return;
      map = L.map('pawfinder-map-' + pickerId).setView([12.9716, 77.5946], 12);
      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
        subdomains: 'abcd',
        maxZoom: 19
      }).addTo(map);
      map.on('click', (event) => {
        const { lat, lng } = event.latlng;
        if (marker) marker.setLatLng(event.latlng);
        else marker = L.marker(event.latlng).addTo(map);
        const coords = { latitude: lat, longitude: lng };
        setSelected(coords);
        onSelect(coords);
      });
    }).catch(() => setMapError('Map could not be loaded. Please try again.'));
    return () => {
      cancelled = true;
      if (map) map.remove();
    };
  }, [onSelect]);

  const pickerId = useIdForPicker();
  return (
    <div style={{ margin: '12px 0', textAlign: 'left' }}>
      <p style={{ marginBottom: 8, fontWeight: 600 }}>Select the location on the map (click the map to place a pin):</p>
      <div id={'pawfinder-map-' + pickerId} style={{ height: 300, width: '100%', borderRadius: 10, overflow: 'hidden', border: '1px solid #ccc' }} />
      {mapError && <p role="alert">{mapError}</p>}
      {selected && <p style={{ fontSize: 14, marginTop: 8 }}>Selected: {selected.latitude.toFixed(5)}, {selected.longitude.toFixed(5)}</p>}
    </div>
  );
}

// Generate stable map container IDs for each picker instance.
let pickerCounter = 0;
function useIdForPicker() {
  const [id] = useState(() => 'map-' + (++pickerCounter));
  return id;
}



// Map of saved reports with coordinate data.
function ReportsMap({ reports }) {
  const [mapError, setMapError] = useState('');
  useEffect(() => {
    let map;
    let cancelled = false;
    loadLeaflet().then((L) => {
      if (cancelled) return;
      const container = document.getElementById('pawfinder-reports-map');
      if (!container) return;
      map = L.map(container).setView([12.9716, 77.5946], 11);
      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
        subdomains: 'abcd',
        maxZoom: 19
      }).addTo(map);
      const locatedReports = reports.filter((report) =>
        typeof report.latitude === 'number' && typeof report.longitude === 'number'
      );
      locatedReports.forEach((report) => {
        L.marker([report.latitude, report.longitude]).addTo(map)
          .bindPopup((() => { const popup = document.createElement('div'); const title = document.createElement('strong'); title.textContent = String(report.status || 'Report') + ' Pet'; popup.appendChild(title); popup.appendChild(document.createElement('br')); popup.appendChild(document.createTextNode(String(report.pet || 'Pet'))); popup.appendChild(document.createElement('br')); popup.appendChild(document.createTextNode(String(report.location || ''))); return popup; })());
      });
      if (locatedReports.length === 1) {
        map.setView([locatedReports[0].latitude, locatedReports[0].longitude], 14);
      } else if (locatedReports.length > 1) {
        map.fitBounds(locatedReports.map((report) => [report.latitude, report.longitude]), { padding: [25, 25] });
      }
    }).catch(() => setMapError('Map could not be loaded.'));
    return () => {
      cancelled = true;
      if (map) map.remove();
    };
  }, [reports]);
  const locatedCount = reports.filter((report) => typeof report.latitude === 'number' && typeof report.longitude === 'number').length;
  return (
    <section>
      <h2>🐾 Pet Reports Map</h2>
      <p>Markers show reports that include a selected map location.</p>
      <div id="pawfinder-reports-map" style={{ height: 380, width: '100%', borderRadius: 10, overflow: 'hidden', border: '1px solid #ccc' }} />
      {mapError && <p role="alert">{mapError}</p>}
      {locatedCount === 0 && <p>No reports with map locations yet.</p>}
    </section>
  );
}

function App() {
  const [reports, setReports] = useState([]);
  const [showAuth, setShowAuth] = useState("login");
  const [user, setUser] = useState(null);
  const [lostCoords, setLostCoords] = useState(null);
  const [foundCoords, setFoundCoords] = useState(null);

  useEffect(() => {
    const loadReports = async () => {
      try {
        const response = await fetch(`${API_URL}/reports`);
        if (!response.ok) throw new Error("Unable to load reports");
        setReports(await response.json());
      } catch (error) {
        console.error("Failed to load reports:", error);
      }
    };
    loadReports();
  }, []);

  const handleSubmit = async (event, status) => {
    event.preventDefault();
    const token = localStorage.getItem("pawfinderToken");
    if (!token) {
      alert("Please log in before submitting a pet report.");
      return;
    }
    const form = event.target;
    const data = new FormData(form);
    const coordinates = status === 'Lost' ? lostCoords : foundCoords;
    const payload = {
      status,
      pet: data.get("pet"),
      petType: data.get("petType") || "",
      location: data.get("location"),
      contact: data.get("contact"),
      description: data.get("description") || "",
      latitude: coordinates?.latitude,
      longitude: coordinates?.longitude
    };
    try {
      const response = await fetch(`${API_URL}/reports`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (!response.ok) {
        alert(result.message || "Failed to submit report");
        return;
      }
      setReports((previous) => [result.report, ...previous]);
      alert(status + " pet report submitted successfully! 🐾");
      form.reset();
      if (status === 'Lost') setLostCoords(null);
      else setFoundCoords(null);
    } catch (error) {
      alert("Cannot connect to server. Check your backend.");
    }
  };

  const handleAuth = async (event) => {
    event.preventDefault();
    const formData = new FormData(event.target);
    const payload = { email: formData.get("email"), password: formData.get("password") };
    if (showAuth === "register") payload.name = formData.get("name");
    const endpoint = showAuth === "register" ? "/register" : "/login";
    try {
      const response = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (!response.ok) {
        alert(result.message || "Authentication failed");
        return;
      }
      alert(result.message);
      if (showAuth === "register") setShowAuth("login");
      else {
        localStorage.setItem("pawfinderToken", result.token);
        setUser({ email: payload.email, token: result.token });
      }
      event.target.reset();
    } catch (error) {
      alert("Cannot connect to server. Check your backend.");
    }
  };

  return (
    <>
      <header><h1>🐾 PawFinder</h1><p>Helping lost pets find their way home.</p></header>
      <main>
        {user && <h2>Welcome, {user.email}!</h2>}
        {!user && <section className="auth-section">
          <h2>Welcome to PawFinder</h2>
          <div className="actions">
            <button onClick={() => setShowAuth("login")}>Login</button>
            <button onClick={() => setShowAuth("register")}>Register</button>
          </div>
          <form onSubmit={handleAuth}>
            {showAuth === "register" && <input type="text" name="name" placeholder="Full Name" required />}
            <input type="email" name="email" placeholder="Email" required />
            <input type="password" name="password" placeholder="Password" required />
            <button type="submit">{showAuth === "login" ? "Login" : "Create Account"}</button>
          </form>
        </section>}
        <h2>Every Pet Deserves to Find Its Way Home</h2>
        <p>Report a missing pet or help reunite a lost pet with its family.</p>
        <div className="actions"><a href="#lost">Report a Lost Pet</a><a href="#found">I Found a Pet</a></div>
        <section id="lost">
          <h2>🐶 Report a Lost Pet</h2>
          <form onSubmit={(event) => handleSubmit(event, 'Lost')}>
            <input name="pet" placeholder="Pet Name" required />
            <input name="petType" placeholder="Pet Type" required />
            <input name="location" placeholder="Last Seen Location (area/address)" required />
            <LocationPicker onSelect={setLostCoords} />
            <input name="contact" placeholder="Contact Number" required />
            <textarea name="description" placeholder="Description" />
            <input type="file" name="image" accept="image/*" />
            <button type="submit">Submit Lost Pet Report</button>
          </form>
        </section>
        <section id="found">
          <h2>🐱 Report a Found Pet</h2>
          <form onSubmit={(event) => handleSubmit(event, 'Found')}>
            <input name="pet" placeholder="Pet Type" required />
            <input name="location" placeholder="Found Location (area/address)" required />
            <LocationPicker onSelect={setFoundCoords} />
            <input name="contact" placeholder="Contact Number" required />
            <textarea name="description" placeholder="Describe the found pet" />
            <input type="file" accept="image/*" />
            <button type="submit">Submit Found Pet Report</button>
          </form>
        </section>
        <section>
          {reports.length === 0 ? <p>No pet reports yet.</p> : reports.map((report) => (
            <div className="report-card" key={report._id || report.id}>
              <h3>{report.status} Pet</h3>
              <p><b>Name/Type:</b> {report.pet}</p>
              {report.petType && <p><b>Pet Type:</b> {report.petType}</p>}
              <p><b>Location:</b> {report.location}</p>
              <p><b>Contact:</b> {report.contact}</p>
              <p><b>Description:</b> {report.description}</p>
              {report.image && <img src={report.image} alt={`Photo of ${report.pet}`} style={{ maxWidth: "100%", width: 320, borderRadius: 10, objectFit: "cover" }} />}\n              {report.owner?.name && <p><b>Reported by:</b> {report.owner.name}</p>}
            </div>
          ))}
        </section>
      </main>
      <footer>© 2026 PawFinder. Made with ❤️ for pets.</footer>
    </>
  );
}

export default App;
