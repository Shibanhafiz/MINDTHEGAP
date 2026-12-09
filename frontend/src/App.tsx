import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthProvider';
import { Layout } from './components/layout/Layout';
import { AuthRoute, ProtectedRoute } from './components/layout/ProtectedRoute';
import { Landing } from './pages/Landing';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { Dashboard } from './pages/Dashboard';
import { Profile } from './pages/Profile';
import { Skills } from './pages/Skills';
import { GitHub } from './pages/GitHub';
import { GitHubRepositoryDetail } from './pages/GitHubRepositoryDetail';
import { Assessments } from './pages/Assessments';
import { AssessmentInstructions } from './pages/AssessmentInstructions';
import { AssessmentAttemptPage } from './pages/AssessmentAttempt';
import { AssessmentResultPage } from './pages/AssessmentResult';
import { AssessmentHistory } from './pages/AssessmentHistory';
import { Career } from './pages/Career';
import { CareerAnalysisDetail } from './pages/CareerAnalysisDetail';
import { Roadmap } from './pages/Roadmap';

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route
            path="/login"
            element={
              <AuthRoute>
                <Login />
              </AuthRoute>
            }
          />
          <Route
            path="/register"
            element={
              <AuthRoute>
                <Register />
              </AuthRoute>
            }
          />
          <Route element={<Layout />}>
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <Profile />
                </ProtectedRoute>
              }
            />
            <Route
              path="/skills"
              element={
                <ProtectedRoute>
                  <Skills />
                </ProtectedRoute>
              }
            />
            <Route
              path="/github"
              element={
                <ProtectedRoute>
                  <GitHub />
                </ProtectedRoute>
              }
            />
            <Route
              path="/github/:repositoryId"
              element={
                <ProtectedRoute>
                  <GitHubRepositoryDetail />
                </ProtectedRoute>
              }
            />
            <Route
              path="/assessments"
              element={
                <ProtectedRoute>
                  <Assessments />
                </ProtectedRoute>
              }
            />
            <Route
              path="/assessments/history"
              element={
                <ProtectedRoute>
                  <AssessmentHistory />
                </ProtectedRoute>
              }
            />
            <Route
              path="/assessments/attempts/:attemptId"
              element={
                <ProtectedRoute>
                  <AssessmentAttemptPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/assessments/attempts/:attemptId/result"
              element={
                <ProtectedRoute>
                  <AssessmentResultPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/assessments/:skillId"
              element={
                <ProtectedRoute>
                  <AssessmentInstructions />
                </ProtectedRoute>
              }
            />
            <Route
              path="/career"
              element={
                <ProtectedRoute>
                  <Career />
                </ProtectedRoute>
              }
            />
            <Route
              path="/career/:analysisId"
              element={
                <ProtectedRoute>
                  <CareerAnalysisDetail />
                </ProtectedRoute>
              }
            />
            <Route
              path="/roadmap"
              element={
                <ProtectedRoute>
                  <Roadmap />
                </ProtectedRoute>
              }
            />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
