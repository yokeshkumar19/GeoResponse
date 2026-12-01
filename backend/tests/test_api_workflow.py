import io
from PIL import ExifTags, Image
from PIL.TiffImagePlugin import IFDRational


def _make_jpeg_bytes(with_drone_exif: bool = False) -> bytes:
    img = Image.new("RGB", (320, 240), color=(90, 120, 150))
    buf = io.BytesIO()
    if not with_drone_exif:
        img.save(buf, format="JPEG")
        return buf.getvalue()

    exif = Image.Exif()
    exif[0x010F] = "DJI"
    exif[0x0110] = "FC3170"
    exif_ifd = exif.get_ifd(ExifTags.IFD.Exif)
    exif_ifd[0x920A] = IFDRational(45, 10)
    exif_ifd[0xA405] = 24
    gps_ifd = exif.get_ifd(ExifTags.IFD.GPSInfo)
    gps_ifd[1] = "N"
    gps_ifd[2] = (IFDRational(37, 1), IFDRational(46, 1), IFDRational(2964, 100))
    gps_ifd[3] = "W"
    gps_ifd[4] = (IFDRational(122, 1), IFDRational(25, 1), IFDRational(984, 100))
    gps_ifd[5] = b"\x00"
    gps_ifd[6] = IFDRational(650, 10)
    img.save(buf, format="JPEG", exif=exif.tobytes())
    raw = buf.getvalue()

    xmp_xml = (
        b"http://ns.adobe.com/xap/1.0/\x00"
        b'<x:xmpmeta xmlns:x="adobe:ns:meta/">'
        b'<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">'
        b'<rdf:Description xmlns:drone-dji="http://www.dji.com/drone-dji/1.0/" '
        b'drone-dji:RelativeAltitude="+45.0" drone-dji:GimbalPitchDegree="-90.0" '
        b'drone-dji:GimbalYawDegree="15.0" />'
        b"</rdf:RDF></x:xmpmeta>"
    )
    xmp_seg = b"\xff\xe1" + (len(xmp_xml) + 2).to_bytes(2, "big") + xmp_xml
    return raw[:2] + xmp_seg + raw[2:]


def _upload_image(client, filename="sample.jpg", data=None, lat=None, lng=None):
    payload = data if data is not None else _make_jpeg_bytes(False)
    form_data = {"title": filename}
    if lat is not None and lng is not None:
        form_data["latitude"] = str(lat)
        form_data["longitude"] = str(lng)
        form_data["location_source"] = "map_click"
    else:
        form_data["location_source"] = "unspecified"
    resp = client.post(
        "/api/v1/images/upload",
        data=form_data,
        files={"file": (filename, payload, "image/jpeg")},
    )
    return resp


def test_health_and_security_headers(client):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"
    assert res.headers["x-content-type-options"] == "nosniff"
    assert res.headers["x-frame-options"] == "DENY"

    sys_res = client.get("/api/v1/system/status")
    assert sys_res.status_code == 200
    assert sys_res.json()["status"] == "operational"


def test_image_upload_lifecycle_and_validation(client):
    up = _upload_image(client, "map.jpg", lat=37.7749, lng=-122.4194)
    assert up.status_code == 201
    img_id = up.json()["id"]
    assert up.json()["latitude"] == 37.7749

    bad_coords = _upload_image(client, "bad.jpg", lat=120.0, lng=-122.0)
    assert bad_coords.status_code == 422

    listed = client.get("/api/v1/images")
    assert listed.status_code == 200
    assert listed.json()["count"] == 1

    fetched = client.get(f"/api/v1/images/{img_id}/file")
    assert fetched.status_code == 200

    deleted = client.delete(f"/api/v1/images/{img_id}")
    assert deleted.status_code == 204


def test_georeferencing_tiers(client):
    drone_img = _upload_image(
        client, "drone.jpg", data=_make_jpeg_bytes(with_drone_exif=True)
    ).json()
    res_drone = client.post(
        f"/api/v1/georeference/{drone_img['id']}",
        json={"confidence_threshold": 0.25, "run_detection": False},
    )
    assert res_drone.status_code == 200
    assert res_drone.json()["georef_status"] == "Georeferenced"

    no_gps_img = _upload_image(client, "nogps.jpg").json()
    res_none = client.post(
        f"/api/v1/georeference/{no_gps_img['id']}",
        json={"confidence_threshold": 0.25, "run_detection": False},
    )
    assert res_none.status_code == 200
    assert res_none.json()["georef_status"] == "Not enough metadata"


def test_change_detection_mismatch_handling(client):
    img_a = _upload_image(client, "a.jpg", lat=37.7749, lng=-122.4194).json()
    img_b = _upload_image(client, "b.jpg", lat=34.0522, lng=-118.2437).json()
    res = client.post(
        "/api/v1/change-detection",
        json={"before_image_id": img_a["id"], "after_image_id": img_b["id"]},
    )
    assert res.status_code == 200
    assert res.json()["overlap_status"] == "mismatch"
    assert res.json()["can_compare"] is False


def test_assessments_and_response_units_workflow(client):
    img = _upload_image(client, "sector.jpg", lat=37.7749, lng=-122.4194).json()
    asm_res = client.post("/api/v1/assessments", json={"image_id": img["id"]})
    assert asm_res.status_code == 201
    asm = asm_res.json()
    assert asm["status"] == "Pending"

    upd = client.patch(
        f"/api/v1/assessments/{asm['assessment_id']}/status",
        json={"status": "Approved", "reviewer_notes": "Verified"},
    )
    assert upd.status_code == 200
    assert upd.json()["status"] == "Approved"

    team = client.post(
        "/api/v1/response-units/teams",
        json={
            "name": "Alpha Rescue",
            "category": "Rescue",
            "personnel_count": 6,
            "base_location": "North Depot",
        },
    ).json()

    # Reject allocation without human approval
    no_approve = client.post(
        "/api/v1/response-units/allocations",
        json={
            "assessment_id": asm["assessment_id"],
            "team_ids": [team["team_id"]],
            "human_approved": False,
            "approved_by": "Lead",
        },
    )
    assert no_approve.status_code == 400

    # Approve allocation
    alloc = client.post(
        "/api/v1/response-units/allocations",
        json={
            "assessment_id": asm["assessment_id"],
            "team_ids": [team["team_id"]],
            "human_approved": True,
            "approved_by": "Lead",
        },
    )
    assert alloc.status_code == 201
    alloc_id = alloc.json()[0]["allocation_id"]

    # Completing allocation frees team back to Available
    comp = client.patch(
        f"/api/v1/response-units/allocations/{alloc_id}/status",
        json={"status": "Completed"},
    )
    assert comp.status_code == 200
    dash = client.get("/api/v1/response-units/dashboard").json()
    assert dash["summary"]["available_teams"] == 1


def test_agent_orchestration_pipeline(client):
    img = _upload_image(client, "orch.jpg", lat=37.7749, lng=-122.4194).json()
    res = client.post(
        "/api/v1/agents/orchestrate",
        json={
            "target_image_ids": [img["id"]],
            "confidence_threshold": 0.25,
            "resources": {
                "rescue_teams": 1,
                "medical_units": 0,
                "heavy_machinery": 0,
                "emergency_vehicles": 1,
            },
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert len(data["agent_traces"]) == 5
    assert data["report"]["human_review_required"] is True
