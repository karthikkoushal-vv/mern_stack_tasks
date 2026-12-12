import React, { useEffect, useId, useRef, useState } from "react";
import { apiClient, getErrorMessage, getInitials } from "../utils/api.js";

export function ProfileModal({ open, user, onClose, onUserUpdated, onNotify }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setError("");
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setError("Choose a JPG, PNG, or WEBP image under 2 MB.");
      return;
    }
    setError("");
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("image", file);
      const { data } = await apiClient.put("/users/profile/image", formData);
      onUserUpdated(data.user);
      onNotify("success", "Profile photo updated.");
    } catch (err) {
      setError(getErrorMessage(err, "Could not upload profile photo."));
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = async () => {
    setError("");
    setUploading(true);
    try {
      const { data } = await apiClient.delete("/users/profile/image");
      onUserUpdated(data.user);
      onNotify("success", "Profile photo removed.");
    } catch (err) {
      setError(getErrorMessage(err, "Could not remove profile photo."));
    } finally {
      setUploading(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="pw-dialog"
      closedby="any"
      aria-labelledby={titleId}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = "";
        onClose();
      }}
    >
      {user && (
        <div className="dialog-body">
          <div className="dialog-header">
            <div>
              <span className="eyebrow">ACCOUNT PROFILE</span>
              <h1 id={titleId}>{user.name}</h1>
            </div>
            <form method="dialog">
              <button className="btn btn-outline btn-sm" type="submit" value="close" autoFocus>Close</button>
            </form>
          </div>

          <div className="profile-modal-card">
            <div className="profile-modal-avatar">
              {user.profileImage?.url ? (
                <img src={user.profileImage.url} alt={user.name} />
              ) : (
                <span>{getInitials(user.name)}</span>
              )}
            </div>
            <div>
              <strong>{user.name}</strong>
              <p>{user.email}</p>
              <span className={`role-pill role-${user.role.toLowerCase()}`}>{user.role}</span>
            </div>
          </div>

          {error && <div className="alert alert-error" role="alert">{error}</div>}

          <div className="profile-upload-controls">
            <label className="btn btn-primary btn-sm">
              {uploading ? "Uploading…" : "Upload profile photo"}
              <input type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={handleUpload} disabled={uploading} />
            </label>
            {user.profileImage?.url && (
              <button className="btn btn-outline btn-sm" type="button" onClick={handleRemove} disabled={uploading}>
                Remove photo
              </button>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
