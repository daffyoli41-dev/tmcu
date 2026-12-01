"use client";

import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import {
  onAuthStateChanged,
  type User,
} from "firebase/auth";
import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Timestamp,
} from "firebase/firestore";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Pencil,
  Save,
  Upload,
  UserRound,
  X,
} from "lucide-react";
import PortalShell from "@/components/banking/portal-shell";
import { CardTitle } from "@/components/banking/banking-ui";
import { auth, db } from "@/lib/firebase/client";
import { createRandomId } from "@/lib/random-id";

type DateValue = Timestamp | string | Date | null | undefined;

type Profile = {
  fullName?: string;
  phoneNumber?: string;
  dateOfBirth?: string;
  gender?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
  customerId?: string;
  accountStatus?: string;
  accountType?: string;
  profilePictureUrl?: string;
  dateJoined?: DateValue;
  updatedAt?: Timestamp;
};

type EditableProfileField =
  | "fullName"
  | "phoneNumber"
  | "dateOfBirth"
  | "gender"
  | "addressLine1"
  | "addressLine2"
  | "city"
  | "state"
  | "country"
  | "postalCode";

const blank: Profile = {
  fullName: "",
  phoneNumber: "",
  dateOfBirth: "",
  gender: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  country: "",
  postalCode: "",
};

const uploadcarePublicKey =
  process.env.NEXT_PUBLIC_UPLOADCARE_PUBLIC_KEY?.trim() ?? "";
const uploadcareCdnBaseUrl = (
  process.env.NEXT_PUBLIC_UPLOADCARE_CDN_BASE_URL?.trim() ||
  "https://25vjbtdo5o.ucarecd.net"
).replace(/\/+$/, "");
const maxPictureBytes = 20 * 1024 * 1024;
const allowedPictureTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

function formatDate(value: DateValue) {
  if (!value) return "Not provided";
  const date =
    value instanceof Date
      ? value
      : typeof value === "string"
        ? new Date(value)
        : value.toDate();
  return Number.isNaN(date.getTime())
    ? "Not provided"
    : date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
}

function InfoField({ label, value }: { label: string; value?: string }) {
  return (
    <div className="profile-info-field">
      <small>{label}</small>
      <strong>{value?.trim() || "Not provided"}</strong>
    </div>
  );
}

function messageFromError(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function errorCode(error: unknown) {
  return error && typeof error === "object" && "code" in error
    ? String(error.code)
    : "";
}

function formatBytes(bytes: number) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("The selected image could not be compressed."));
      },
      mimeType,
      quality,
    );
  });
}

function randomFilename(contentType: string) {
  const extension =
    contentType === "image/webp"
      ? "webp"
      : contentType === "image/png"
        ? "png"
        : "jpg";
  return `${createRandomId()}.${extension}`;
}

function profilePictureDisplayUrl(url?: string) {
  if (!url) return "";
  const match = url.match(
    /^https:\/\/(?:ucarecdn\.com|[a-z0-9-]+\.ucarecd\.net)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/.*)?$/i,
  );
  return match
    ? `${uploadcareCdnBaseUrl}/${match[1]}/-/preview/750x1000/`
    : url;
}

async function optimizePicture(source: File) {
  const bitmap = await createImageBitmap(source);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("Your browser could not prepare the image for upload.");
  }

  try {
    const attempts = [
      { maxEdge: 1920, quality: 0.9 },
      { maxEdge: 1600, quality: 0.85 },
      { maxEdge: 1440, quality: 0.8 },
      { maxEdge: 1280, quality: 0.75 },
      { maxEdge: 1024, quality: 0.7 },
      { maxEdge: 768, quality: 0.62 },
    ];
    const targetSize = Math.floor(source.size * 0.75);
    let smallestSmallerBlob: Blob | null = null;

    for (const attempt of attempts) {
      const scale = Math.min(
        1,
        attempt.maxEdge / Math.max(bitmap.width, bitmap.height),
      );
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      const optimized = await canvasToBlob(
        canvas,
        source.type,
        attempt.quality,
      );
      if (optimized.type !== source.type) continue;

      if (optimized.size < source.size) {
        if (!smallestSmallerBlob || optimized.size < smallestSmallerBlob.size) {
          smallestSmallerBlob = optimized;
        }
      }

      if (optimized.size <= targetSize && optimized.size < source.size) {
        return new File([optimized], randomFilename(optimized.type), {
          type: optimized.type,
          lastModified: Date.now(),
        });
      }
    }

    if (smallestSmallerBlob) {
      return new File(
        [smallestSmallerBlob],
        randomFilename(smallestSmallerBlob.type),
        {
          type: smallestSmallerBlob.type,
          lastModified: Date.now(),
        },
      );
    }

    return new File([source], randomFilename(source.type), {
      type: source.type,
      lastModified: Date.now(),
    });
  } finally {
    bitmap.close();
  }
}

export default function SettingsPage() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile>(blank);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPicture, setUploadingPicture] = useState(false);
  const [editing, setEditing] = useState(false);
  const [pictureFile, setPictureFile] = useState<File | null>(null);
  const [picturePreviewUrl, setPicturePreviewUrl] = useState("");
  const [pendingPictureUrl, setPendingPictureUrl] = useState("");
  const [compressionSummary, setCompressionSummary] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!auth || !db) {
      setError("Firebase is not configured.");
      setLoading(false);
      return;
    }

    const firebaseAuth = auth;
    const firestore = db;
    let stopProfile: (() => void) | undefined;
    const stopAuth = onAuthStateChanged(firebaseAuth, (signedInUser) => {
      setUser(signedInUser);
      stopProfile?.();
      if (!signedInUser) {
        setProfile(blank);
        setLoading(false);
        return;
      }

      setLoading(true);
      stopProfile = onSnapshot(
        doc(firestore, "users", signedInUser.uid),
        (snapshot) => {
          const data = snapshot.exists()
            ? (snapshot.data() as Profile)
            : {};
          setProfile({
            ...blank,
            ...data,
            fullName: data.fullName || signedInUser.displayName || "",
            phoneNumber: data.phoneNumber || signedInUser.phoneNumber || "",
          });
          setLoading(false);
        },
        (snapshotError) => {
          setError(snapshotError.message);
          setLoading(false);
        },
      );
    });

    return () => {
      stopAuth();
      stopProfile?.();
    };
  }, []);

  useEffect(() => {
    if (!pictureFile) {
      setPicturePreviewUrl("");
      return;
    }
    const previewUrl = URL.createObjectURL(pictureFile);
    setPicturePreviewUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [pictureFile]);

  const joined = useMemo(
    () => formatDate(profile.dateJoined || user?.metadata.creationTime),
    [profile.dateJoined, user?.metadata.creationTime],
  );

  function field(key: EditableProfileField, label: string, type = "text") {
    return (
      <label className="profile-edit-field" key={key}>
        {label}
        <input
          type={type}
          value={profile[key] ?? ""}
          onChange={(event) =>
            setProfile((current) => ({ ...current, [key]: event.target.value }))
          }
        />
      </label>
    );
  }

  function selectPicture(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setNotice("");
    setError("");
    setPendingPictureUrl("");
    setCompressionSummary("");
    if (!file) return;
    if (!allowedPictureTypes.has(file.type)) {
      setPictureFile(null);
      setError("Choose a JPEG, PNG, or WebP image.");
      event.target.value = "";
      return;
    }
    if (file.size === 0) {
      setPictureFile(null);
      setError("The selected image is empty.");
      event.target.value = "";
      return;
    }
    if (file.size > maxPictureBytes) {
      setPictureFile(null);
      setError("Choose an image smaller than 20 MB.");
      event.target.value = "";
      return;
    }
    setPictureFile(file);
  }

  async function uploadPicture() {
    if (!user || !db) {
      setError("Sign in to save your profile picture.");
      return;
    }
    if (!pendingPictureUrl && !pictureFile) {
      setError("Choose a picture before uploading.");
      return;
    }
    if (!pendingPictureUrl && !uploadcarePublicKey) {
      setError(
        "Uploadcare is not configured. Add NEXT_PUBLIC_UPLOADCARE_PUBLIC_KEY to the app environment.",
      );
      return;
    }

    setUploadingPicture(true);
    setNotice("");
    setError("");
    const firestore = db;
    try {
      let pictureUrl = pendingPictureUrl;
      if (!pictureUrl && pictureFile) {
        const optimizedFile = await optimizePicture(pictureFile);
        const remainingPercent = Math.round(
          (optimizedFile.size / pictureFile.size) * 100,
        );
        const formData = new FormData();
        formData.append("UPLOADCARE_PUB_KEY", uploadcarePublicKey);
        formData.append("UPLOADCARE_STORE", "1");
        formData.append("file", optimizedFile, optimizedFile.name);

        const response = await fetch("https://upload.uploadcare.com/base/", {
          method: "POST",
          body: formData,
        });
        const responseData: unknown = await response.json().catch(() => null);
        const uploadResult =
          responseData && typeof responseData === "object"
            ? (responseData as Record<string, unknown>)
            : {};
        if (!response.ok) {
          const detail =
            typeof uploadResult.error === "string"
              ? uploadResult.error
              : "Uploadcare could not upload this image.";
          throw new Error(detail);
        }

        const fileId = uploadResult.file;
        if (
          typeof fileId !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            fileId,
          )
        ) {
          throw new Error("Uploadcare returned an invalid file ID.");
        }
        pictureUrl = `${uploadcareCdnBaseUrl}/${fileId}/-/preview/750x1000/`;
        setPendingPictureUrl(pictureUrl);
      }

      if (!user.email) {
        throw new Error("Your Firebase account needs an email address to save the profile.");
      }
      await setDoc(
        doc(firestore, "users", user.uid),
        {
          uid: user.uid,
          email: user.email,
          profilePictureUrl: pictureUrl,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      setProfile((current) => ({ ...current, profilePictureUrl: pictureUrl }));
      setPictureFile(null);
      setPendingPictureUrl("");
      setNotice("Your profile picture was uploaded and saved.");
    } catch (uploadError) {
      setError(
        errorCode(uploadError) === "permission-denied"
          ? "Firestore blocked saving your picture. Publish the updated firestore.rules, including permission for profilePictureUrl, and retry."
          : messageFromError(uploadError, "Could not save your profile picture."),
      );
    } finally {
      setUploadingPicture(false);
    }
  }

  async function saveProfile() {
    if (!user || !db) {
      setError("Sign in to save your profile.");
      return;
    }
    setSaving(true);
    setNotice("");
    setError("");
    const firestore = db;
    try {
      await setDoc(
        doc(firestore, "users", user.uid),
        {
          uid: user.uid,
          fullName: profile.fullName || user.displayName || "",
          phoneNumber: profile.phoneNumber || user.phoneNumber || "",
          dateOfBirth: profile.dateOfBirth || "",
          gender: profile.gender || "",
          addressLine1: profile.addressLine1 || "",
          addressLine2: profile.addressLine2 || "",
          city: profile.city || "",
          state: profile.state || "",
          country: profile.country || "",
          postalCode: profile.postalCode || "",
          email: user.email || "",
          updatedAt: serverTimestamp(),
          ...(profile.dateJoined
            ? {}
            : { dateJoined: serverTimestamp(), createdAt: serverTimestamp() }),
        },
        { merge: true },
      );
      setEditing(false);
      setNotice("Your profile details have been saved to Firestore.");
    } catch (saveError) {
      setError(messageFromError(saveError, "Unable to save profile. Please try again."));
    } finally {
      setSaving(false);
    }
  }

  const displayedPicture =
    picturePreviewUrl ||
    pendingPictureUrl ||
    profilePictureDisplayUrl(profile.profilePictureUrl) ||
    "";
  const initials = (profile.fullName || user?.email || "U")
    .trim()
    .slice(0, 1)
    .toUpperCase();

  return (
    <PortalShell
      title="My profile"
      description="Your personal information and contact details stored in your customer profile."
    >
      {loading ? (
        <section className="portal-card profile-loading">
          <Loader2 className="animate-spin" /> Loading your Firestore profile…
        </section>
      ) : (
        <>
          <section className="portal-card profile-overview-card">
            <div className="profile-hero">
              <div className="profile-avatar-xl">
                {displayedPicture ? (
                  <img src={displayedPicture} alt="Your profile picture" />
                ) : (
                  initials
                )}
              </div>
              <div className="profile-hero-copy">
                <h2>{profile.fullName || "Customer profile"}</h2>
                <p>{user?.email || "Email not available"}</p>
                <div className="profile-badges">
                  <span className="profile-badge">
                    {profile.accountStatus || "Profile active"}
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="bank-button secondary profile-edit-btn"
                onClick={() => {
                  setEditing((current) => !current);
                  setNotice("");
                  setError("");
                }}
              >
                {editing ? <><X size={16} /> Cancel edit</> : <><Pencil size={16} /> Edit profile</>}
              </button>
            </div>
            <div className="profile-info-grid">
              <InfoField label="Full name" value={profile.fullName} />
              <InfoField label="Email address" value={user?.email || ""} />
              <InfoField label="Phone number" value={profile.phoneNumber} />
              <InfoField label="Date of birth" value={formatDate(profile.dateOfBirth)} />
              <InfoField label="Gender" value={profile.gender} />
              <InfoField label="Customer ID" value={profile.customerId || user?.uid} />
              <InfoField label="Date joined" value={joined} />
              <InfoField label="Account status" value={profile.accountStatus || "Active"} />
              <InfoField label="Account type" value={profile.accountType || "Personal banking"} />
            </div>
          </section>

          <section className="portal-card">
            <CardTitle
              title="Profile picture"
              subtitle="Choose a JPEG, PNG, or WebP image up to 20 MB. It will be resized and compressed to about 75% of its original size while keeping its format."
            />
            <div className="profile-picture-control">
              <div className="profile-picture-preview">
                {displayedPicture ? (
                  <img src={displayedPicture} alt="Profile picture preview" />
                ) : (
                  <UserRound size={30} />
                )}
              </div>
              <div className="profile-picture-actions">
                <label className="bank-button secondary profile-picture-select">
                  <Camera size={16} />
                  Choose picture
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={selectPicture}
                  />
                </label>
                {(pictureFile || pendingPictureUrl) && (
                  <button
                    type="button"
                    className="bank-button"
                    disabled={uploadingPicture}
                    onClick={() => void uploadPicture()}
                  >
                    {uploadingPicture ? (
                      <><Loader2 size={16} className="animate-spin" /> Saving…</>
                    ) : (
                      <><Upload size={16} /> {pendingPictureUrl ? "Save uploaded picture" : "Upload and save"}</>
                    )}
                  </button>
                )}
                <small>
                  {compressionSummary ||
                    (uploadcarePublicKey
                      // ? "The image URL will be saved"
                      // : "Set NEXT_PUBLIC_UPLOADCARE_PUBLIC_KEY to enable uploads."
                    ?'':''
                    )
                      }
                </small>
              </div>
            </div>
          </section>

          <section className="portal-card">
            <CardTitle
              title="Contact & residential address"
              subtitle="Your registered contact information from your customer record."
            />
            <div className="profile-address-grid">
              <InfoField label="Address line 1" value={profile.addressLine1} />
              <InfoField label="Address line 2" value={profile.addressLine2} />
              <InfoField label="City" value={profile.city} />
              <InfoField label="State / Province" value={profile.state} />
              <InfoField label="Country" value={profile.country} />
              <InfoField label="Postal code" value={profile.postalCode} />
            </div>
          </section>

          {editing && (
            <section className="portal-card profile-edit-card">
              <CardTitle
                title="Edit personal information"
                subtitle="Changes are saved to your Firestore profile."
              />
              <div className="profile-edit-grid">
                {field("fullName", "Full name")}
                {field("phoneNumber", "Phone number", "tel")}
                {field("dateOfBirth", "Date of birth", "date")}
                {field("gender", "Gender")}
                {field("addressLine1", "Address line 1")}
                {field("addressLine2", "Address line 2")}
                {field("city", "City")}
                {field("state", "State / Province")}
                {field("country", "Country")}
                {field("postalCode", "Postal code")}
              </div>
              <button
                type="button"
                className="bank-button profile-save"
                disabled={saving}
                onClick={() => void saveProfile()}
              >
                {saving ? <><Loader2 size={16} /> Saving…</> : <><Save size={16} /> Save profile</>}
              </button>
            </section>
          )}

          {notice && (
            <div className="profile-feedback success">
              <CheckCircle2 size={17} /> {notice}
            </div>
          )}
          {error && (
            <div className="profile-feedback error">
              <AlertCircle size={17} /> {error}
            </div>
          )}

          <section className="portal-card">
            <CardTitle
              title="Sign-in security"
              subtitle="Security controls for your signed-in Firebase account."
            />
            <div className="settings-line">
              <Mail />
              <span>
                <b>One-time passcode</b>
                <small>A one-time code is required after password sign-in.</small>
              </span>
              <span className="security-tag">OTP</span>
            </div>
            <div className="settings-line">
              <KeyRound />
              <span>
                <b>Password management</b>
                <small>Use the sign-in page password reset to reset your password.</small>
              </span>
              <a href="/login">Manage</a>
            </div>
            <div className="settings-line">
              <Lock />
              <span>
                <b>Trusted devices</b>
                <small>Device management is not connected yet.</small>
              </span>
              <span className="security-tag">Coming soon</span>
            </div>
          </section>
        </>
      )}
    </PortalShell>
  );
}
