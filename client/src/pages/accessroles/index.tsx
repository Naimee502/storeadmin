import React from "react";
import { useNavigate } from "react-router";
import { NamedMasterPage } from "../departments";

/** Access roles: names here; what each role can do is set in Settings → Access Role. */
const AccessRoles: React.FC<{ deleted?: boolean }> = ({ deleted }) => {
  const navigate = useNavigate();
  return (
    <NamedMasterPage
      kind="accessroles"
      deleted={deleted}
      onView={(row) => navigate(`/settings?role=${row.id}`)}
    />
  );
};

export default AccessRoles;
