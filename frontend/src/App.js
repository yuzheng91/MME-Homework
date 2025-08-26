import "./App.css";
import ResultViewer from "./components/ResultViewer";
import JobSearch from "./components/JobSearch";
import Reference from './components/Reference';
import Epitope from "./components/Epitope";
import Query from "./components/Query";
import PerfectMatch from "./components/PerfectMatch";
import ReferenceDetail from "./components/ReferenceDetail";

import { BrowserRouter as Router, Routes, Route } from "react-router-dom";

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<ResultViewer />} />
        <Route path="/jobsearch" element={<JobSearch />} />
        <Route path="/reference" element={<Reference />} />
        <Route path="/epitope" element={<Epitope />} />
        <Route path="/query" element={<Query />} />
        <Route path="/perfect_match" element={<PerfectMatch />} />
        <Route path="/reference/detail" element={<ReferenceDetail />} />
      </Routes>
    </Router>
  );
}

export default App;
