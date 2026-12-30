import { useCallback, useMemo } from 'react';
import { useMutation, useQuery, type WatchQueryFetchPolicy } from '@apollo/client';
import {
  ADD_ACCOUNT,
  DELETE_ACCOUNT,
  APPROVE_ACCOUNT,
  EDIT_ACCOUNT,
  RESET_ACCOUNT,
} from '../../mutations/accounts';
import {
  ADD_CITY,
  REMOVE_CITY,
  GET_PARTY_CITIES,
  GET_ACCOUNTS,
  GET_ACCOUNTS_LITE,
  GET_ACCOUNTS_LIST,
  GET_ACCOUNTS_PAGE,
  GET_ACCOUNT_BY_ID,
  GET_PARTY_OUTSTANDING_SUMMARY,
} from '../../queries/accounts';
import { useAppDispatch, useAppSelector } from '../../../redux/hooks';
import { showMessage } from '../../../redux/slices/message';

/** City dropdown: the business's cities, the picked ones included; add and remove tell the user how it went. */
export const useCities = (picked: string[], skip = false) => {
  const { data } = useQuery(GET_PARTY_CITIES, { skip, fetchPolicy: 'cache-and-network' });
  const [addCityMutation] = useMutation(ADD_CITY, { refetchQueries: [GET_PARTY_CITIES] });
  const [removeCityMutation] = useMutation(REMOVE_CITY, { refetchQueries: [GET_PARTY_CITIES] });
  const dispatch = useAppDispatch();
  const known = picked.filter(Boolean).join('\n');
  const cityOptions = useMemo(() => {
    const seen = new Map<string, string>();
    [...known.split('\n').filter(Boolean), ...(data?.getPartyCities || [])].forEach((c: string) => {
      const key = c.trim().toLowerCase();
      if (!seen.has(key)) seen.set(key, c);
    });
    return [...seen.values()].map((c) => ({ label: c, value: c })).sort((a, b) => a.label.localeCompare(b.label));
  }, [known, data]);
  /** Saved spelling, or "" when it could not be added. */
  const addCity = useCallback(async (name: string): Promise<string> => {
    try {
      const { data: res } = await addCityMutation({ variables: { name } });
      return res?.addCity || name.trim();
    } catch (e: any) {
      dispatch(showMessage({ message: e?.message || 'Could not add the city.', type: 'error' }));
      return '';
    }
  }, [addCityMutation, dispatch]);
  const removeCity = useCallback(async (name: string): Promise<boolean> => {
    try {
      const { data: res } = await removeCityMutation({ variables: { name } });
      const parties: string[] = res?.removeCity || [];
      const more = parties.length > 3 ? ` and ${parties.length - 3} more` : '';
      dispatch(showMessage({
        message: `${name} removed from the list.${parties.length ? ` Still set on: ${parties.slice(0, 3).join(', ')}${more}. Edit them to correct the city.` : ''}`,
        type: 'success',
        ...(parties.length ? { duration: 10000 } : {}),
      }));
      return true;
    } catch (e: any) {
      dispatch(showMessage({ message: e?.message || 'Could not remove the city.', type: 'error' }));
      return false;
    }
  }, [removeCityMutation, dispatch]);
  return { cityOptions, addCity, removeCity };
};

export const useAccountMutations = () => {
  const [addAccountMutation] = useMutation(ADD_ACCOUNT);
  const [editAccountMutation] = useMutation(EDIT_ACCOUNT);
  const [deleteAccountMutation] = useMutation(DELETE_ACCOUNT);
  const [approveAccountMutation] = useMutation(APPROVE_ACCOUNT);
  const [resetAccountMutation] = useMutation(RESET_ACCOUNT);

  return {
    addAccountMutation,
    editAccountMutation,
    deleteAccountMutation,
    approveAccountMutation,
    resetAccountMutation,
  };
};

/** @param fetchPolicy "cache-and-network" where a party may have just been created. */
// Lite variant for party dropdowns / labels.
export const useAccountsLiteQuery = (status: boolean = true, fetchPolicy?: WatchQueryFetchPolicy) => {
  const { type, admin, branch, staff } = useAppSelector((state) => state.auth);
  const adminId =
    type === 'admin' ? admin?.id : type === 'branch' ? branch?.admin?.id : type === 'staff' ? staff?.admin?.id : undefined;

  const { data, loading, error, refetch } = useQuery(GET_ACCOUNTS_LITE, {
    variables: { filter: { admin: adminId, status } },
    skip: !adminId,
    fetchPolicy,
  });

  return { data, loading, error, refetch };
};

// Party Accounts list page only (lite fields).
export const useAccountsListQuery = (status: boolean = true, fetchPolicy?: WatchQueryFetchPolicy) => {
  const { type, admin, branch, staff } = useAppSelector((state) => state.auth);
  const adminId =
    type === 'admin' ? admin?.id : type === 'branch' ? branch?.admin?.id : type === 'staff' ? staff?.admin?.id : undefined;

  const { data, loading, error, refetch } = useQuery(GET_ACCOUNTS_LIST, {
    variables: { filter: { admin: adminId, status } },
    skip: !adminId,
    fetchPolicy,
  });

  return { data, loading, error, refetch };
};

/** Party Accounts list page: one server page; `listVariables` lets Export fetch all rows. */
export const useAccountsPageQuery = ({
  page,
  pageSize,
  search,
  columnFilters = [],
  directPartiesOnly = false,
}: {
  page: number;
  pageSize: number;
  search: string;
  columnFilters?: { key: string; value: string }[];
  directPartiesOnly?: boolean;
}) => {
  const { type, admin, branch, staff } = useAppSelector((state) => state.auth);
  const adminId =
    type === 'admin' ? admin?.id : type === 'branch' ? branch?.admin?.id : type === 'staff' ? staff?.admin?.id : undefined;

  const filter = { admin: adminId, status: true };
  const { data, loading, error, refetch } = useQuery(GET_ACCOUNTS_PAGE, {
    variables: { filter, page, pageSize, search, columnFilters, directPartiesOnly },
    skip: !adminId,
    fetchPolicy: 'cache-and-network',
    notifyOnNetworkStatusChange: true,
  });

  return {
    items: data?.getAccountsPage?.items ?? [],
    total: data?.getAccountsPage?.total ?? 0,
    subPartyCount: data?.getAccountsPage?.subPartyCount ?? 0,
    loading,
    error,
    refetch,
    listVariables: { filter },
  };
};

export const useAccountsQuery = (status: boolean = true, fetchPolicy?: WatchQueryFetchPolicy) => {
  const { type, admin, branch, staff } = useAppSelector((state) => state.auth);
  const selectedBranchId = useAppSelector((state) => state.selectedBranch.branchId);

  const adminId =
    type === 'admin' ? admin?.id : type === 'branch' ? branch?.admin?.id : type === 'staff' ? staff?.admin?.id : undefined;
  const branchid =
    type === 'admin' ? selectedBranchId : type === 'branch' ? branch?.id : type === 'staff' ? staff?.branchid?.id : undefined;

  const { data, loading, error, refetch } = useQuery(GET_ACCOUNTS, {
    variables: {
      filter: {
        admin: adminId,
        status,
      },
    },
    skip: !adminId,
    fetchPolicy,
  });

  return { data, loading, error, refetch };
};

/** Outstanding per party id; `status` matches useAccountsQuery (live vs deleted). */
export const usePartyOutstandingSummaryQuery = (status: boolean = true) => {
  const { type, admin, branch, staff } = useAppSelector((state) => state.auth);

  const adminId =
    type === 'admin' ? admin?.id : type === 'branch' ? branch?.admin?.id : type === 'staff' ? staff?.admin?.id : undefined;

  const { data, loading, error, refetch } = useQuery(GET_PARTY_OUTSTANDING_SUMMARY, {
    variables: { filter: { admin: adminId, status } },
    skip: !adminId,
    fetchPolicy: 'cache-and-network',
  });

  const outstandingById = useMemo(() => {
    const map: Record<string, number> = {};
    (data?.getPartyOutstandingSummary || []).forEach((row: any) => {
      if (row?.id) map[row.id] = Number(row.outstanding) || 0;
    });
    return map;
  }, [data]);

  return { outstandingById, loading, error, refetch };
};

export const useDeletedAccountsQuery = () => {
  return useAccountsQuery(false);
};

export const useAccountByIDQuery = (id: string) => {
  const { type, admin, branch, staff } = useAppSelector((state) => state.auth);

  const adminId =
    type === 'admin' ? admin?.id : type === 'branch' ? branch?.admin?.id : type === 'staff' ? staff?.admin?.id : undefined;

  const { data, loading, error } = useQuery(GET_ACCOUNT_BY_ID, {
    variables: { id, adminId },
    skip: !id || !adminId,
  });

  return { data, loading, error };
};

import { GET_ACCOUNTS_PICK } from '../../queries/accounts';

/** Party pickers that need code and channel (lite); same filter as useAccountsQuery. */
export const useAccountsPickQuery = (status: boolean = true) => {
  const { type, admin, branch, staff } = useAppSelector((state) => state.auth);
  const adminId =
    type === 'admin' ? admin?.id : type === 'branch' ? branch?.admin?.id : type === 'staff' ? staff?.admin?.id : undefined;

  const { data, loading, error, refetch } = useQuery(GET_ACCOUNTS_PICK, {
    variables: { filter: { admin: adminId, status } },
    skip: !adminId,
    fetchPolicy: 'cache-and-network',
  });

  return { data, loading, error, refetch };
};
