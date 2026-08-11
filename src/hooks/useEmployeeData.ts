import { useQuery } from '@tanstack/react-query';
import { employeeApi } from '../services/api';
import type { Employee, FetchState } from '../types';

interface UseEmployeeDataResult {
  employees: Employee[];
  state: FetchState;
  error: string | null;
  refetch: () => void;
  isFetching: boolean;
}

// Maps MongoDB backend employee document to Frontend Employee interface
export function mapMongoEmployeeToFrontend(raw: any, index = 0): Employee {
  const deptName = raw.department?.name || raw.departmentId?.name || raw.department || 'Engineering';
  const locCity = raw.location?.city || raw.locationId?.city || raw.location || 'Hyderabad';
  const role = raw.roleName || raw.role || 'Developer';

  return {
    id: raw.id || raw._id || raw.employeeCode || `EMP-${String(index + 1).padStart(5, '0')}`,
    name: raw.fullName || raw.name || `${raw.firstName || ''} ${raw.lastName || ''}`.trim() || 'Employee',
    department: deptName as any,
    location: locCity as any,
    role: role as any,
    salary: raw.salary || 65000,
    status: raw.employmentStatus === 'active' || raw.status === 'active' ? 'active' : 'terminated',
    performanceScore: raw.performanceScore || 80,
    riskLevel: raw.riskLevel || 'low',
    hireDate: raw.hireDate ? new Date(raw.hireDate).toISOString().split('T')[0] : '2025-01-15',
    email: raw.email || raw.companyEmail || `emp${index + 1}@enterprise.com`,
    phone: raw.phone || '+91 9800000000',
    experience: raw.experienceYears || raw.experience || 3,
    trainingCompletion: raw.trainingCompletion || 85,
    terminationDate: raw.terminationDate ? new Date(raw.terminationDate).toISOString().split('T')[0] : null,
    managerId: raw.managerId ? String(raw.managerId) : null,
    onboardingStatus: raw.onboardingStatus || 'Completed',
    offboardingStatus: raw.offboardingStatus || 'None',
    skills: Array.isArray(raw.skills) ? raw.skills : ['React', 'TypeScript', 'Node.js'],
  };
}

// Fetches real MongoDB employees from Express backend API with dynamic pagination
const fetchEmployees = async (simulateErrorRate: number, _signal?: AbortSignal): Promise<Employee[]> => {
  if (simulateErrorRate > 0 && Math.random() < simulateErrorRate) {
    throw new Error('Unable to reach the workforce data service. Please try again.');
  }

  const rawList = await employeeApi.getAllEmployees();
  if (Array.isArray(rawList)) {
    return rawList.map((emp: any, idx: number) => mapMongoEmployeeToFrontend(emp, idx));
  }
  return [];
};

export function useEmployeeData(simulateErrorRate = 0): UseEmployeeDataResult {
  const { data, error, isLoading, isError, refetch, isFetching } = useQuery<Employee[], Error>({
    queryKey: ['employees', simulateErrorRate],
    queryFn: ({ signal }) => fetchEmployees(simulateErrorRate, signal),
    staleTime: 5 * 60 * 1000, // cache for 5 mins
    retry: 2,
  });

  let state: FetchState = 'idle';
  if (isLoading) {
    state = 'loading';
  } else if (isError) {
    state = 'error';
  } else if (data && data.length === 0) {
    state = 'empty';
  } else if (data) {
    state = 'success';
  }

  return {
    employees: data || [],
    state,
    error: isError && error ? error.message : null,
    refetch,
    isFetching,
  };
}
