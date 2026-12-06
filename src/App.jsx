import { useEffect, useState } from 'react';
import './App.css';

const API_URL = "https://pawfinder-lapj.onrender.com";

async function uploadPetImage(file, token) {
  if (!file) return "";

  const formData = new FormData();
  formData.append("image", file);

  const response = await fetch(`${API_URL}/upload`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData
  });

  const text = await response.text();

  let result;
  try {
    result = JSON.parse(text);
  } catch {
    throw new Error(`Server returned non-JSON: ${text.slice(0, 200)}`);
  }

  if (!response.ok) {
    throw new Error(result.message || "Image upload failed");
  }

  return result.imageUrl;
}
 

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
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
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
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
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
  const [adoptions, setAdoptions] = useState([]);
  const [matchResults, setMatchResults] = useState({});
  const [matchingReportId, setMatchingReportId] = useState(null);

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
    fetch(`${API_URL}/adoptions`).then(r => r.ok ? r.json() : []).then(setAdoptions).catch(console.error);
  }, []);


  const findPetMatches = async (reportId) => {
    setMatchingReportId(reportId);
    try {
      const response = await fetch(`${API_URL}/reports/${reportId}/matches`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Could not find matches");
      setMatchResults(previous => ({ ...previous, [reportId]: result.matches || [] }));
    } catch (error) {
      alert(error.message || "Could not find possible matches");
    } finally {
      setMatchingReportId(null);
    }
  };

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
    try {
      const imageFile = data.get("image");
      const imageUrl = imageFile && imageFile.size ? await uploadPetImage(imageFile, token) : "";

      const payload = {
        status,
        pet: data.get("pet"),
        petType: data.get("petType") || "",
        location: data.get("location"),
        contact: data.get("contact"),
        description: data.get("description") || "",
        image: imageUrl,
        latitude: coordinates?.latitude,
        longitude: coordinates?.longitude
      };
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
      console.error("Pet report upload/submission error:", error);
      alert(`Pet report failed: ${error.message || "Unknown error"}`);
    }
  };


  const handleAdoptionSubmit = async (event) => {
    event.preventDefault();
    const token = localStorage.getItem("pawfinderToken");
    if (!token) return alert("Please log in to post a pet for adoption.");
    const form = event.target;
    const data = new FormData(form);
    try {
      const file = data.get("image");
      const image = file && file.size ? await uploadPetImage(file, token) : "";
      const payload = { petName: data.get("petName"), petType: data.get("petType"), breed: data.get("breed"), age: data.get("age"), description: data.get("description"), location: data.get("location"), contact: data.get("contact"), image };
      const response = await fetch(`${API_URL}/adoptions`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok) return alert(result.message || "Failed to post listing");
      setAdoptions(previous => [result.listing, ...previous]);
      form.reset();
      alert("Pet listed for adoption!");
    } catch (error) { alert(error.message || "Failed to post adoption listing"); }
  };

  const applyToAdopt = async (listingId) => {
    const token = localStorage.getItem("pawfinderToken");
    if (!token) return alert("Please log in to apply.");
    const message = window.prompt("Write a short message for the pet owner (optional):") || "";
    try {
      const response = await fetch(`${API_URL}/adoptions/${listingId}/apply`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ message }) });
      const result = await response.json();
      if (!response.ok) return alert(result.message || "Application failed");
      const refreshed = await fetch(`${API_URL}/adoptions`).then(r => r.json());
      setAdoptions(refreshed);
      alert(result.message);
    } catch { alert("Could not submit application."); }
  };

  const manageApplication = async (listingId, applicationId, status) => {
    const token = localStorage.getItem("pawfinderToken");
    try {
      const response = await fetch(`${API_URL}/adoptions/${listingId}/applications/${applicationId}`, { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ status }) });
      const result = await response.json();
      if (!response.ok) return alert(result.message || "Could not update application");
      setAdoptions(previous => previous.map(item => item._id === listingId ? result.listing : item));
    } catch { alert("Could not update application."); }
  };

  const deleteAdoption = async (listingId) => {
    if (!window.confirm("Delete this adoption listing?")) return;
    const token = localStorage.getItem("pawfinderToken");
    try {
      const response = await fetch(`${API_URL}/adoptions/${listingId}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      const result = await response.json();
      if (!response.ok) return alert(result.message || "Delete failed");
      setAdoptions(previous => previous.filter(item => item._id !== listingId));
    } catch { alert("Could not delete listing."); }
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
      {!user ? (
        <div className="auth-page">
          <div className="auth-brand"><div className="auth-paw">🐾</div><h1>PawFinder</h1><p>Helping lost pets find their way home.</p></div>
          <section className="auth-card">
            <h2>{showAuth === "login" ? "Welcome back!" : "Create your account"}</h2>
            <p>{showAuth === "login" ? "Sign in to continue helping pets." : "Join PawFinder and make a difference."}</p>
            <form onSubmit={handleAuth}>
              {showAuth === "register" && <input type="text" name="name" placeholder="Full Name" required />}
              <input type="email" name="email" placeholder="Email address" required />
              <input type="password" name="password" placeholder="Password" required />
              <button type="submit">{showAuth === "login" ? "Login" : "Create Account"}</button>
            </form>
            <p className="auth-switch">{showAuth === "login" ? "Don't have an account?" : "Already have an account?"} <button type="button" className="text-button" onClick={() => setShowAuth(showAuth === "login" ? "register" : "login")}>{showAuth === "login" ? "Register" : "Login"}</button></p>
          </section>
          <p className="auth-footer">Every pet deserves to find its way home. ❤️</p>
        </div>
      ) : (
        <>
          <header className="main-header"><div><h1>🐾 PawFinder</h1><p>Helping lost pets find their way home.</p></div><nav className="main-nav"><a href="#lost">Lost Pets</a><a href="#found">Found Pets</a><a href="#adoption">Adoption</a><a href="#reports">Reports</a><button type="button" onClick={() => {localStorage.removeItem("pawfinderToken");setUser(null);setShowAuth("login");}}>Logout</button></nav></header>
          <main>
            <h2>Welcome, {user.email}!</h2>
            <h2>Every Pet Deserves to Find Its Way Home</h2>
            <p>Report a missing pet or help reunite a lost pet with its family.</p>
            <div className="actions"><a href="#lost">Report a Lost Pet</a><a href="#found">I Found a Pet</a><a href="#adoption">Adoption</a></div>
            <section id="lost">
              <h2>🐶 Report a Lost Pet</h2>
              <form onSubmit={(event) => handleSubmit(event, 'Lost')}>
                <input name="pet" placeholder="Pet Name" required /><input name="petType" placeholder="Pet Type" required />
                <input name="location" placeholder="Last Seen Location (area/address)" required /><LocationPicker onSelect={setLostCoords} />
                <input name="contact" placeholder="Contact Number" required /><textarea name="description" placeholder="Description" />
                <input type="file" name="image" accept="image/*" /><button type="submit">Submit Lost Pet Report</button>
              </form>
            </section>
            <section id="found">
              <h2>🐱 Report a Found Pet</h2>
              <form onSubmit={(event) => handleSubmit(event, 'Found')}>
                <input name="pet" placeholder="Pet Type" required /><input name="location" placeholder="Found Location (area/address)" required />
                <LocationPicker onSelect={setFoundCoords} /><input name="contact" placeholder="Contact Number" required />
                <textarea name="description" placeholder="Describe the found pet" /><input type="file" name="image" accept="image/*" />
                <button type="submit">Submit Found Pet Report</button>
              </form>
            </section>
            <section id="adoption"><h2>🐾 Give a Pet a Loving Home</h2><p>Post pets looking for a home or apply to adopt one.</p>
              <form onSubmit={handleAdoptionSubmit}>
                <input name="petName" placeholder="Pet Name" required /><input name="petType" placeholder="Pet Type (dog, cat, etc.)" required />
                <input name="breed" placeholder="Breed (optional)" /><input name="age" placeholder="Age (optional)" /><input name="location" placeholder="Location" required />
                <input name="contact" placeholder="Contact Number" required /><textarea name="description" placeholder="Pet details and temperament" required />
                <input type="file" name="image" accept="image/*" /><button type="submit">Post for Adoption</button>
              </form>
            </section>
            <section><h2>🐶 Pets Available for Adoption</h2>
              {adoptions.length === 0 ? <p>No adoption listings yet.</p> : adoptions.map(listing => (
                <div className="report-card" key={listing._id}>
                  <h3>{listing.petName}</h3><p><b>Type:</b> {listing.petType} {listing.breed && `— ${listing.breed}`}</p>{listing.age && <p><b>Age:</b> {listing.age}</p>}
                  <p><b>Location:</b> {listing.location}</p><p><b>Contact:</b> {listing.contact}</p><p>{listing.description}</p>
                  {listing.image && <img src={listing.image} alt={listing.petName} style={{maxWidth:"100%",width:320,borderRadius:10,objectFit:"cover"}} />}
                  <p><b>Status:</b> {listing.status}</p><p><b>Posted by:</b> {listing.owner?.name || "User"}</p>
                  {listing.status === "Available" && <button type="button" onClick={() => applyToAdopt(listing._id)}>Apply to Adopt</button>}
                  {listing.owner?._id === JSON.parse(atob(user.token.split(".")[1])).id && <button type="button" onClick={() => deleteAdoption(listing._id)}>Delete Listing</button>}
                  {listing.owner?._id === JSON.parse(atob(user.token.split(".")[1])).id && listing.applications?.length > 0 && <div style={{marginTop:15}}><h4>Applications</h4>
                    {listing.applications.map(application => <div key={application._id} style={{padding:10,borderTop:"1px solid #eee"}}><p><b>{application.applicant?.name || "Applicant"}</b>: {application.message || "No message"} — {application.status}</p>
                      {listing.status === "Available" && application.status === "Pending" && <><button type="button" onClick={() => manageApplication(listing._id,application._id,"Accepted")}>Accept</button> <button type="button" onClick={() => manageApplication(listing._id,application._id,"Rejected")}>Reject</button></>}</div>)}
                  </div>}
                </div>
              ))}
            </section>
            <section id="reports"><h2>🐾 Lost and Found Reports</h2>{reports.length === 0 ? <p>No pet reports yet.</p> : reports.map(report => (
              <div className="report-card" key={report._id || report.id}><h3>{report.status} Pet</h3><p><b>Name/Type:</b> {report.pet}</p>{report.petType && <p><b>Pet Type:</b> {report.petType}</p>}
                <p><b>Location:</b> {report.location}</p><p><b>Contact:</b> {report.contact}</p><p><b>Description:</b> {report.description}</p>
                <button type="button" onClick={() => findPetMatches(report._id)} disabled={matchingReportId === report._id}>
                  {matchingReportId === report._id ? "Finding matches..." : "Find Possible Matches"}
                </button>
                {matchResults[report._id] && (
                  <div className="match-results">
                    <h4>Possible {report.status === "Lost" ? "Found" : "Lost"} Pet Matches</h4>
                    {matchResults[report._id].length === 0 ? <p>No likely matches found yet.</p> : matchResults[report._id].map(match => (
                      <div key={match.report._id} className="match-item">
                        <p><b>{match.report.status}:</b> {match.report.pet} ({match.report.petType || "Pet"})</p>
                        <p><b>Match score:</b> {match.score}%</p>
                        <p><b>Location:</b> {match.report.location}</p>
                        {match.distanceKm !== null && <p><b>Distance:</b> {match.distanceKm.toFixed(1)} km</p>}
                        <p><b>Why it matched:</b> {match.reasons.join(", ")}</p>
                        {match.report.image && <img src={match.report.image} alt={match.report.pet} style={{maxWidth:"100%",width:180,borderRadius:8}} />}
                      </div>
                    ))}
                  </div>
                )}
                {report.image && <img src={report.image} alt={`Photo of ${report.pet}`} style={{maxWidth:"100%",width:320,borderRadius:10,objectFit:"cover"}} />}{report.owner?.name && <p><b>Reported by:</b> {report.owner.name}</p>}
              </div>))}
            </section>
          </main><footer>© 2026 PawFinder. Made with ❤️ for pets.</footer>
        </>
      )}
    </>
  );;
}

export default App;
