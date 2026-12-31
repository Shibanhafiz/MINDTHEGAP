import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthProvider';
import { Layout } from './components/layout/Layout';
import { AdminRoute, AuthRoute, ProtectedRoute } from './components/layout/ProtectedRoute';
import { Landing } from './pages/Landing';
import { NotFound } from './pages/NotFound';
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
import { Opportunities } from './pages/Opportunities';
import { OpportunityDetail } from './pages/OpportunityDetail';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { AdminUsers } from './pages/admin/AdminUsers';
import { AdminQuestions } from './pages/admin/AdminQuestions';
import { AdminOpportunities } from './pages/admin/AdminOpportunities';
import { AdminReports } from './pages/admin/AdminReports';
import { Resume } from './pages/Resume';
import { ResumeEditor } from './pages/ResumeEditor';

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
              path="/opportunities"
              element={
                <ProtectedRoute>
                  <Opportunities />
                </ProtectedRoute>
              }
            />

            <Route
              path="/opportunities/:opportunityId"
              element={
                <ProtectedRoute>
                  <OpportunityDetail />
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

            <Route
              path="/resume"
              element={
                <ProtectedRoute>
                  <Resume />
                </ProtectedRoute>
              }
            />

            <Route
              path="/resume/editor"
              element={
                <ProtectedRoute>
                  <ResumeEditor />
                </ProtectedRoute>
              }
            />

            <Route
              path="/resume-analyses"
              element={
                <ProtectedRoute>
                  <Navigate to="/resume" replace />
                </ProtectedRoute>
              }
            />

            <Route
              path="/admin"
              element={
                <AdminRoute>
                  <AdminDashboard />
                </AdminRoute>
              }
            />

            <Route
              path="/admin/users"
              element={
                <AdminRoute>
                  <AdminUsers />
                </AdminRoute>
              }
            />

            <Route
              path="/admin/questions"
              element={
                <AdminRoute>
                  <AdminQuestions />
                </AdminRoute>
              }
            />

            <Route
              path="/admin/opportunities"
              element={
                <AdminRoute>
                  <AdminOpportunities />
                </AdminRoute>
              }
            />

            <Route
              path="/admin/reports"
              element={
                <AdminRoute>
                  <AdminReports />
                </AdminRoute>
              }
            />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;