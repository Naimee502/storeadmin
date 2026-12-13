import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import { useAppDispatch, useAppSelector } from "../../redux/hooks";
import DataTable from "../../components/datatable";
import HomeLayout from "../../layouts/home";
import { useCategoriesListQuery, useCategoryMutations, useReorderCategories } from "../../graphql/hooks/categories";
import CategoryReorder from "../../components/categoryreorder";
import { FaSort } from "react-icons/fa";
import { useImageUpload } from "../../graphql/hooks/uploads";
import { showLoading, hideLoading } from "../../redux/slices/loader";
import { showMessage } from "../../redux/slices/message";
import { selectModuleActions } from "../../redux/slices/permissions";
import { useBranchWise } from "../../hooks/usebranchwise";
import { SpecDefEditor, type SpecDef } from "../../components/customfields";

type MediaField = "image" | "banner" | "video";
const MEDIA_FIELDS: MediaField[] = ["image", "banner", "video"];
type CategoryForm = { categoryname: string; status: boolean; videourl: string } & Record<MediaField, string>;
const EMPTY_FORM: CategoryForm = { categoryname: "", status: true, image: "", banner: "", video: "", videourl: "" };
// Same cap as the hero banner video: every shopper downloads it.
const MAX_VIDEO_MB = 25;
const YT_ID = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([\w-]{11})/;
const isVideoLink = (u: string) => YT_ID.test(u) || /^https?:\/\/\S+\.(mp4|webm|mov|m3u8)(\?\S*)?$/i.test(u);

const Categories = () => {
  const actions = useAppSelector(state => selectModuleActions(state, "categories"));
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { type, admin, branch } = useAppSelector((state) => state.auth);
  // Lite list query — grid columns + inline-form fields only.
  const { data, refetch } = useCategoriesListQuery();
  const categoryList = data?.getCategories || [];
  const isLoading = useAppSelector((state) => state.loader.isLoading);

  const adminId = admin?.id;

  const { addCategoryMutation, editCategoryMutation, deleteCategoryMutation } =
    useCategoryMutations();
  const { uploadImageMutation, deleteImages } = useImageUpload();
  const { reorderCategories, loading: reordering } = useReorderCategories();
  const [isReorderOpen, setIsReorderOpen] = useState(false);

  const handleSaveOrder = async (ids: string[]) => {
    try {
      await reorderCategories(ids);
      await refetch();
      dispatch(showMessage({ message: "Category order saved.", type: "success" }));
    } catch (error) {
      console.error(error);
      dispatch(showMessage({ message: "Failed to save category order.", type: "error" }));
      throw error;
    }
  };

  // Form state for add/edit
  const bw = useBranchWise();
  const formPerms = useAppSelector((s: any) => s.permissions.permissions?.formPermissions?.categories);
  const [formValues, setFormValues] = useState<CategoryForm>(EMPTY_FORM);
  // Files picked per media field; uploaded on Save.
  const [files, setFiles] = useState<Partial<Record<MediaField, File>>>({});

  // Media at edit start; a file is deleted after save if replaced or removed.
  const previousUrls = useRef<Partial<Record<MediaField, string>>>({});
  const [formErrors, setFormErrors] = useState<{ categoryname?: string; videourl?: string }>({});
  const previousVideoUrl = useRef("");
  // Spec fields are opt-in per business; off keeps this screen as it was.
  const specsOn = useAppSelector((s: any) => !!s.adminsettings.settings?.productSpecsOn);
  const [specRow, setSpecRow] = useState<any>(null);
  const [specDefs, setSpecDefs] = useState<SpecDef[]>([]);
  const [savingSpecs, setSavingSpecs] = useState(false);

  const openSpecs = (row: any) => {
    const cat = categoryList.find((c: any) => c.id === row.id);
    setSpecRow(cat || row);
    setSpecDefs((cat?.specdefs || []).map((d: any) => ({ ...d, options: d.options || [] })));
  };

  const saveSpecs = async () => {
    setSavingSpecs(true);
    try {
      await editCategoryMutation({
        variables: {
          id: specRow.id,
          input: {
            categoryname: specRow.categoryname,
            image: specRow.image || "",
            status: specRow.status !== false,
            admin: adminId,
            specdefs: specDefs
              .filter((d) => String(d.label || "").trim())
              .map(({ key, label, type, options, print, required }) => ({
                key, label: label.trim(), type, options: (options || []).map((o) => o.trim()).filter(Boolean), print: !!print, required: !!required,
              })),
          },
        },
      });
      await refetch();
      setSpecRow(null);
      dispatch(showMessage({ message: "Spec fields saved.", type: "success" }));
    } catch (e: any) {
      dispatch(showMessage({ message: e?.message || "Could not save spec fields.", type: "error" }));
    } finally {
      setSavingSpecs(false);
    }
  };
  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const isMedia = (name: string): name is MediaField => (MEDIA_FIELDS as string[]).includes(name);

  // A File means the picker fired: preview via blob URL, upload on Save.
  const handleFormChange = (name: string, value: string | boolean | File) => {
    if (value instanceof File && isMedia(name)) {
      if (name === "video") {
        if (!value.type.startsWith("video/")) {
          dispatch(showMessage({ message: "Please choose a video file (MP4 works everywhere).", type: "error" }));
          return;
        }
        if (value.size > MAX_VIDEO_MB * 1024 * 1024) {
          dispatch(showMessage({ message: `Video is too large. Keep it under ${MAX_VIDEO_MB} MB.`, type: "error" }));
          return;
        }
      }
      setFiles((prev) => ({ ...prev, [name]: value }));
      setFormValues((prev) => {
        if (prev[name].startsWith("blob:")) URL.revokeObjectURL(prev[name]);
        return { ...prev, [name]: URL.createObjectURL(value) };
      });
      return;
    }

    // Clear a picture / video; the saved file is deleted on Save.
    if (isMedia(name) && value === "") {
      setFiles((prev) => ({ ...prev, [name]: undefined }));
      setFormValues((prev) => {
        if (prev[name].startsWith("blob:")) URL.revokeObjectURL(prev[name]);
        return { ...prev, [name]: "" };
      });
      return;
    }

    setFormValues((prev) => ({ ...prev, [name]: value }));
  };

  // Simple validation
  const validateForm = () => {
    const errors: { categoryname?: string; videourl?: string } = {};
    if (!formValues.categoryname.trim()) {
      errors.categoryname = "Category name is required";
    }
    const link = formValues.videourl.trim();
    if (link && !isVideoLink(link)) {
      errors.videourl = "Enter a YouTube link or a direct .mp4 video link";
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Handle Edit button click: populate form and open form
  const handleEdit = (row: any) => {
    bw.startEdit(row);
    setFormValues({
      categoryname: row.categoryname,
      status: row.status === "Active",
      image: row.image || "",
      banner: row.banner || "",
      video: row.video || "",
      videourl: row.videourl || "",
    });
    previousVideoUrl.current = row.videourl || "";
    setFiles({});
    previousUrls.current = { image: row.image || "", banner: row.banner || "", video: row.video || "" };
    setIsEditing(true);
    setEditingId(row.id);
  };

  // Mount only. Cached rows → refresh quietly without the blocking loader.
  useEffect(() => {
    const fetchAndDispatch = async () => {
      const blocking = !data?.getCategories?.length;
      if (blocking) dispatch(showLoading());
      try {
        await refetch();
      } catch (error) {
        console.error("Error fetching categories:", error);
      } finally {
        if (blocking) dispatch(hideLoading());
      }
    };

    fetchAndDispatch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, refetch]);

  const handleFormSubmit = async () => {
    if (!validateForm()) return;
    const move = isEditing ? bw.moveInput(true) : {};
    if (!move) return;
    dispatch(showLoading());
    try {
      // Upload the picked files only on Save.
      const urls = { image: "", banner: "", video: "" } as Record<MediaField, string>;
      for (const f of MEDIA_FIELDS) {
        const file = files[f];
        urls[f] = file
          ? (await uploadImageMutation({ variables: { file } })).data?.uploadImage?.url || ""
          : formValues[f].startsWith("blob:") ? "" : formValues[f];
      }
      const uploadedUrl = urls.image;
      // Banner / video are sent only when used, so a plain save needs nothing new from the server.
      const media = {
        ...(urls.banner || previousUrls.current.banner ? { banner: urls.banner } : {}),
        ...(urls.video || previousUrls.current.video ? { video: urls.video } : {}),
        ...(formValues.videourl.trim() || previousVideoUrl.current ? { videourl: formValues.videourl.trim() } : {}),
      };

      if (isEditing && editingId) {
        // Edit mutation
        await editCategoryMutation({
          variables: {
            id: editingId,
            input: {
              categoryname: formValues.categoryname,
              image: uploadedUrl || "",
              ...media,
              status: formValues.status,
              admin: adminId,
              ...move,
            },
          },
        });
        dispatch(showMessage({ message: "Category updated successfully.", type: "success" }));
      } else {
        // Add mutation
        await addCategoryMutation({
          variables: {
            input: {
              categoryname: formValues.categoryname,
              image: uploadedUrl || "",
              ...media,
              status: formValues.status,
              admin: adminId,
              ...(bw.on && !isEditing ? { branchid: bw.defaultBranch || null } : {}),
            },
          },
        });
        dispatch(showMessage({ message: "Category added successfully.", type: "success" }));
      }

      // Delete old files now that nothing points at them.
      const replaced = MEDIA_FIELDS.map((f) => previousUrls.current[f]).filter((u, i) => u && u !== urls[MEDIA_FIELDS[i]]) as string[];
      previousUrls.current = {};
      previousVideoUrl.current = "";
      if (replaced.length) void deleteImages(replaced);

      await refetch();
      setFormValues(EMPTY_FORM);
      setFiles({});
      setIsEditing(false);
      setEditingId(null);
    } catch (error) {
      if (error?.message?.includes("E11000")) {
        dispatch(showMessage({ message: "Category name already exists.", type: "error" }));
      } else {
        dispatch(showMessage({ message: (error as any)?.graphQLErrors?.[0]?.message || "Failed to save category. Please try again.", type: "error" }));
      }
    } finally {
      dispatch(hideLoading());
    }
  };

  const columns = [
    { label: "Seq Number", key: "seqNo" },
    { label: "Category Code", key: "categorycode" },
    { label: "Category Name", key: "categoryname" },
    { label: "Status", key: "status" },
  ];

  // Server returns storefront order, so Seq Number is the app/website position.
  const tableData = [...categoryList].map((cat: any, index: number) => ({
    ...cat,
    seqNo: index + 1,
    status: cat.status ? "Active" : "Inactive",
  }));

  const handleExport = () => {
    const exportData = [...categoryList].map((cat: any, index: number) => ({
      ID: index + 1,
      CategoryName: cat.categoryname || "-",
      Status: cat.status ? "true" : "false",
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Categories");

    const excelBuffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
    const dataBlob = new Blob([excelBuffer], { type: "application/octet-stream" });
    saveAs(dataBlob, "categories.xlsx");
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const data = new Uint8Array(event.target?.result as ArrayBuffer);
      const workbook = XLSX.read(data, { type: "array" });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      const jsonData: any[] = XLSX.utils.sheet_to_json(worksheet, { defval: "" });

      const importedCategories = jsonData.map((row) => ({
        categoryname: row.CategoryName || "",
        status: row.Status === "true" || row.Status === "1" || row.Status === true,
      }));

      // TODO: Call addCategories mutation for bulk insert
      console.log("Imported Categories:", importedCategories);
    };

    reader.readAsArrayBuffer(file);
    e.target.value = "";
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  return (
    <HomeLayout>
      <div className="w-full px-2 sm:px-6 pt-4 pb-6">
        <input
          type="file"
          accept=".xlsx"
          ref={fileInputRef}
          onChange={handleFileChange}
          style={{ display: "none" }}
        />

        <DataTable
          requireBranchForAdd={bw.pickBranch}
          title="Manage Categories"
          columns={columns}
          data={tableData}
          {...actions}
          // Inline form replaces the Add button on this page.
          showAdd={false}
          showView={false}
          showSpecs={specsOn && !!actions?.showEdit}
          onSpecs={openSpecs}
          onView={(row) => console.log("View", row)}
          onEdit={(row) => handleEdit(row)}
          onDelete={async (row) => {
            if (window.confirm(`Are you sure you want to delete "${row.categoryname}"?`)) {
              try {
                await deleteCategoryMutation({ variables: { id: row.id } });
                await refetch();
                dispatch(showMessage({ message: "Category deleted.", type: "success" }));
              } catch (error) {
                console.error(error);
                dispatch(showMessage({ message: "Failed to delete category.", type: "error" }));
              }
            }
          }}
          onImport={handleImportClick}
          onExport={handleExport}
          onAdd={() => navigate("/categories")}
          onShowDeleted={() => navigate("/categories/deletedentries")}
          toolbarActions={
            actions.showRearrange && categoryList.length > 1 ? (
              <button
                onClick={() => setIsReorderOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-[13px] font-medium text-slate-700 hover:bg-slate-50"
                title="Change the display order"
              >
                <FaSort className="text-indigo-600" />
                Rearrange
              </button>
            ) : null
          }
          entriesOptions={[5, 10, 25]}
          defaultEntriesPerPage={10}
          isLoading={isLoading}
          formRules={{ perms: formPerms, mode: isEditing ? "edit" : "add" }}
          formFields={[
            {
              name: "categoryname",
              label: "Category Name",
              type: "text",
              placeholder: "Enter category name",
            },
            {
              name: "image",
              label: "Image",
              type: "file",
              accept: "image/*",
            },
            // Opt-in (Form Permissions): shown on the app / website when the category is opened.
            {
              name: "banner",
              label: "Banner",
              type: "file",
              accept: "image/*",
              defaultOff: true,
            },
            {
              name: "video",
              label: "Video",
              type: "file",
              accept: "video/mp4,video/webm,video/quicktime,video/*",
              defaultOff: true,
            },
            {
              name: "videourl",
              label: "Video Link (YouTube / MP4)",
              type: "text",
              placeholder: "https://youtu.be/...",
              defaultOff: true,
            },
          ]}
          formValues={formValues}
          formErrors={formErrors}
          onFormChange={handleFormChange}
          onFormSubmit={handleFormSubmit}
        />

        {specRow && (
          <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4">
            <div className="mt-10 w-full max-w-3xl rounded-lg bg-white p-4 shadow-lg">
              <h2 className="mb-2 text-[15px] font-semibold text-slate-800">Spec Fields — {specRow.categoryname}</h2>
              <SpecDefEditor defs={specDefs} onChange={setSpecDefs} />
              <div className="mt-3 flex justify-end gap-2">
                <button type="button" className="h-8 rounded-md border border-slate-300 px-3 text-[13px]" onClick={() => setSpecRow(null)}>Cancel</button>
                <button type="button" disabled={savingSpecs} className="h-8 rounded-md bg-indigo-600 px-3 text-[13px] font-semibold text-white disabled:opacity-50" onClick={saveSpecs}>Save</button>
              </div>
            </div>
          </div>
        )}

        <CategoryReorder
          isOpen={isReorderOpen}
          onClose={() => setIsReorderOpen(false)}
          categories={categoryList.map((c: any) => ({
            id: c.id,
            categoryname: c.categoryname,
            categorycode: c.categorycode,
          }))}
          onSave={handleSaveOrder}
          saving={reordering}
        />
      </div>
    </HomeLayout>
  );
};

export default Categories;
